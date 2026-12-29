/**
 * SpatialAtlasView.tsx — SVG-first interactive G09 Spatial Atlas candidate.
 *
 * Implements the first vertical slice from #2520:
 * Editorial entrypoint -> L0 panoramic atlas (REF04) -> expandable real clusters ->
 * Jacob 12 Tribes radial (REF06) & Abraham family (REF09) -> L2 DetailPanel &
 * RelationshipInspector -> Back with preserved context & camera.
 *
 * Zero external graph/zoom dependencies; shares canonical state, search, focus,
 * theme, DetailPanel, RelationshipInspector, and SplitView with GenealogyTree.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import type { Person, LineageFilter, RuntimeGenealogyRelation } from './types';
import { computeFocusLineage } from './focusGraph';
import {
  automaticGenealogySearchResult,
  genealogySearchOptionContext,
  genealogySearchOptionLabel,
  searchGenealogyPeople,
} from './search';
import {
  AbrahamCovenantVignette,
  ChristAureole,
  EditorialCrownCrest,
  EditorialOrnament,
  FitViewIcon,
  SparkStarIcon,
  SpatialIcon,
  FamilyMiniature,
  JacobPatriarchPortrait,
  getSpatialPalette,
  type SpatialIconId,
  type SpatialPalette,
} from './spatialIcons';
import {
  L0_FAN_METRICS,
  SPATIAL_ERAS,
  SPATIAL_L0_ERA_BANDS,
  UNPOPULATED_DRAFT_CLUSTERS,
  buildAbrahamFamilyScene,
  buildClusterBranchScene,
  buildTribes12Scene,
  createInitialSpatialState,
  getClusterFanMembers,
  popSpatialBack,
  pushClusterNav,
  pushPersonNav,
  spatialEntryFromUrl,
  atlasModeFromUrl,
  resolveSpatialScene,
  sceneStops,
  relativeStop,
  type ResolvedSpatialCluster,
  type SpatialCamera,
  type SpatialLineTone,
  type SpatialNavState,
  type SpatialStageMode,
} from './spatialScene';
import { atlasProjection, readAtlasView } from './atlasProjection';
import { starPainter } from './atlasLabels';
import './SpatialAtlasView.css';

interface SpatialAtlasViewProps {
  persons: Person[];
  relations: RuntimeGenealogyRelation[];
  selected: Person | null;
  hasActiveDrawer?: boolean;
  activeId: string | null;
  showLineage: LineageFilter;
  showGolden: boolean;
  onChangeLineage: (filter: LineageFilter) => void;
  onToggleGolden: () => void;
  onSelectPerson: (person: Person | null, focusId?: string | null, pathTargetId?: string) => void;
  onInspectRelation: (relation: RuntimeGenealogyRelation) => void;
  onOpenSplit: () => void;
  onStartTour: () => void;
  tourActive?: boolean;
  tourPersonId?: string | null;
  navigateTarget?: { id: string; seq: number } | null;
  tourBanner?: ReactNode;
  onExitSpatial: () => void;
}

const MIN_CAMERA_ZOOM = 0.28;
const MAX_CAMERA_ZOOM = 3.6;
const FAR_ZOOM = 0.52;
type Plate = { x: number; y: number; w: number; h: number };

// Four nested slices share their profile and one camera vector. Turning
// the atlas changes the parent only, never the geometry of every card.
function PlateSides({ box, radius, depth }: { box: Plate; radius: number; depth: number }) {
  const { x, y, w, h } = box;
  const r = Math.min(radius, w / 2, h / 2);
  const profile = `M${x + r} ${y}h${w - 2*r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2*r}` +
    `a${r} ${r} 0 0 1 ${-r} ${r}h${2*r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2*r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
  return (
    <g className="g09-relief" aria-hidden="true" pointerEvents="none"
      style={{ '--g09-depth': depth } as CSSProperties}>
      <path d={profile} fill="url(#g09-bronze)" stroke="var(--genealogy-gold)" />
      <path d={profile} fill="url(#g09-bronze)" />
      <path d={profile} fill="url(#g09-bronze)" stroke="url(#g09-gold-grad)" strokeWidth=".85" />
      <path d={profile} fill="url(#g09-bronze)" />
    </g>
  );
}

function showAngle(input: HTMLInputElement | null, degrees: number) {
  if (!input) return;
  const label = degrees + '°';
  if (input.valueAsNumber !== degrees) input.valueAsNumber = degrees;
  if (input.getAttribute('aria-valuetext') !== label) input.setAttribute('aria-valuetext', label);
  const output = input.nextElementSibling;
  if (output instanceof HTMLOutputElement && output.value !== label) output.value = label;
}

function StarPoint({ x, y, w, h, ink }: { x: number; y: number; w: number; h: number; ink: string }) {
  // Retain the entire original clickable rectangle and all edge endpoints.
  const radius = Math.min(19, h * 0.42, w * 0.4);
  return (
    <g className="g09-star" transform={`translate(${x + w / 2},${y + h / 2})`}
      pointerEvents="none" aria-hidden="true">
      <circle r={radius * 1.25} fill="url(#g09-halo)" />
      <circle className="g09-star-ring" r={radius * .88} fill="none" stroke={ink} strokeWidth="2" />
      <circle r={radius * 0.51} fill={ink} stroke="url(#g09-gold-grad)" strokeWidth="2" />
      <circle r={radius * 0.29} fill="url(#g09-pearl)" />
    </g>
  );
}

function compactSvgLabel(text: string | undefined, maxLen = 24): string {
  if (!text) return '';
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

function toneColor(tone: SpatialLineTone, pal: SpatialPalette): string {
  switch (tone) {
    case 'messianic':
      return pal.messianic;
    case 'matthew':
      return pal.matthew;
    case 'luke':
      return pal.luke;
    case 'patriarch':
      return pal.patriarch;
    case 'cainite':
      return pal.cainite;
    case 'relation':
    default:
      return pal.relation;
  }
}

interface FanLeafItem {
  kind: 'person' | 'more';
  person?: Person;
  remainingCount?: number;
  totalAdmitted: number;
  x: number;
  y: number;
  w: number;
  h: number;
  stemPath: string;
}

function layoutClusterFanItems(
  cluster: ResolvedSpatialCluster,
): FanLeafItem[] {
  const slice = getClusterFanMembers(cluster, cluster.anchorId, 2);
  if (slice.shown.length === 0) return [];
  const dir = cluster.side === 'left' ? -1 : 1;
  const edgeX = cluster.side === 'left' ? cluster.x : cluster.x + cluster.w;
  const cy = cluster.y + cluster.h / 2;
  const totalSlots = slice.shown.length + (slice.remainingCount > 0 ? 1 : 0);
  const { leafW, leafH, pitch, gap } = L0_FAN_METRICS;
  const startTop = cy - ((totalSlots - 1) * pitch) / 2 - leafH / 2;
  const items: FanLeafItem[] = [];

  const pushItem = (
    idx: number,
    entry: { kind: 'person' | 'more'; person?: Person; remainingCount?: number },
  ) => {
    const lx = dir === -1 ? edgeX - gap - leafW : edgeX + gap;
    const ly = startTop + idx * pitch;
    const anchorX = dir === -1 ? lx + leafW : lx;
    const anchorY = ly + leafH / 2;
    const startY = cy + (idx - (totalSlots - 1) / 2) * 11;
    const midX = (edgeX + anchorX) / 2;
    items.push({
      ...entry,
      totalAdmitted: slice.totalAdmitted,
      x: lx,
      y: ly,
      w: leafW,
      h: leafH,
      stemPath: `M ${edgeX.toFixed(1)} ${startY.toFixed(1)} C ${midX.toFixed(1)} ${startY.toFixed(1)}, ${midX.toFixed(1)} ${anchorY.toFixed(1)}, ${anchorX.toFixed(1)} ${anchorY.toFixed(1)}`,
    });
  };

  slice.shown.forEach((person, idx) => pushItem(idx, { kind: 'person', person }));
  if (slice.remainingCount > 0) {
    pushItem(slice.shown.length, { kind: 'more', remainingCount: slice.remainingCount });
  }
  return items;
}

function fitBoundsToViewport(
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  viewportW: number,
  viewportH: number,
  padding = 42,
  bottomPadding = padding,
  l0FitMode: SpatialStageMode | 'fit' = 'fit',
): SpatialCamera {
  const bw = Math.max(100, bounds.maxX - bounds.minX);
  const bh = Math.max(100, bounds.maxY - bounds.minY);
  const availW = Math.max(120, viewportW - padding * 2);
  const availH = Math.max(120, viewportH - padding - bottomPadding);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;

  if (l0FitMode === 'portrait') {
    const zoom = Math.max(0.82, Math.min(1.06, availW / bw));
    return {
      x: viewportW / 2 - cx * zoom,
      y: padding - bounds.minY * zoom,
      zoom,
    };
  }

  if (l0FitMode === 'landscape') {
    const zoom = Math.max(0.84, Math.min(1.08, availH / bh));
    return {
      x: padding - bounds.minX * zoom,
      y: padding + availH / 2 - cy * zoom,
      zoom,
    };
  }

  if (l0FitMode === 'desktop') {
    const rawZoom = Math.min(availW / bw, availH / bh);
    const minReadable = availW / bw >= 0.58 ? Math.min(0.625, availW / bw) : rawZoom;
    const zoom = Math.max(MIN_CAMERA_ZOOM, Math.min(1.18, Math.max(rawZoom, minReadable)));
    const fitsHeight = bh * zoom <= availH;
    return {
      x: viewportW / 2 - cx * zoom,
      y: fitsHeight ? padding + availH / 2 - cy * zoom : padding - bounds.minY * zoom,
      zoom,
    };
  }

  const zoom = Math.max(MIN_CAMERA_ZOOM, Math.min(1.18, Math.min(availW / bw, availH / bh)));
  return {
    x: viewportW / 2 - cx * zoom,
    y: padding + availH / 2 - cy * zoom,
    zoom,
  };
}

export function SpatialAtlasView({
  persons,
  relations,
  selected,
  hasActiveDrawer = false,
  activeId,
  showLineage,
  showGolden,
  onChangeLineage,
  onToggleGolden,
  onSelectPerson,
  onInspectRelation,
  onOpenSplit,
  onStartTour,
  tourActive = false,
  tourPersonId = null,
  navigateTarget = null,
  tourBanner = null,
  onExitSpatial,
}: SpatialAtlasViewProps) {
  const [dark, setDark] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  );
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const obs = new MutationObserver(() => {
      setDark(document.documentElement.classList.contains('dark'));
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  const palette = useMemo(() => getSpatialPalette(dark), [dark]);

  const [nav, setNav] = useState<SpatialNavState>(() => {
    const base = createInitialSpatialState();
    if (typeof window === 'undefined') return base;
    const saved = window.history.state?.g09Spatial === true ? window.history.state : null;
    if (saved?.nav && typeof saved.nav === 'object') {
      const savedNav = saved.nav as SpatialNavState;
      const validLevel = savedNav.level === 'l0' || savedNav.level === 'l1' || savedNav.level === 'l2';
      const validPerson = savedNav.level !== 'l2' ||
        (typeof savedNav.activePersonId === 'string' && savedNav.activePersonId.length > 0);
      if (validLevel && validPerson) return savedNav;
    }
    const params = new URLSearchParams(window.location.search);
    return spatialEntryFromUrl(params, params.get('person'));
  });
  const [pose, setPose] = useState(() => {
    if (typeof window === 'undefined') return readAtlasView(null, true);
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const flat = Boolean(connection?.saveData) || window.matchMedia('(forced-colors: active)').matches;
    return readAtlasView(window.history.state?.g09Spatial ? window.history.state.pose : null, flat);
  });
  const { relief, yaw, tilt } = pose;
  const navRef = useRef(nav);
  navRef.current = nav;

  // Person records may hydrate after the spatial URL/history state. Resolve the
  // restored drawer when its record becomes available instead of dropping L2.
  useEffect(() => {
    if (nav.level !== 'l2' || !nav.activePersonId) return;
    const person = persons.find(item => item.id === nav.activePersonId);
    if (person && !previousDrawerOpenRef.current && (selected?.id !== person.id || activeId !== person.id)) {
      onSelectPerson(person, person.id, nav.pathTargetId);
    }
  }, [nav.level, nav.pathTargetId, nav.activePersonId, persons, selected?.id, activeId, onSelectPerson]);

  // Render L0 whenever no cluster is active (including L0 -> L2 person details),
  // and keep L1 rendered when L2 is opened from inside a cluster.
  const sceneLevel: 'l0' | 'l1' = nav.clusterId ? 'l1' : 'l0';

  const hasMountedUrlSyncRef = useRef(false);
  const suppressNextHistoryPushRef = useRef(false);
  const replaceNextHistoryEntryRef = useRef(false);
  const historyIndexRef = useRef(typeof window !== 'undefined' && window.history.state?.g09Spatial === true && Number.isInteger(window.history.state.index) ? window.history.state.index as number : 0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);

    if (nav.extent) url.searchParams.set('extent', nav.extent);
    else url.searchParams.delete('extent');
    if (!hasMountedUrlSyncRef.current) {
      hasMountedUrlSyncRef.current = true;
      // Preserve the public overview URL on first paint.
      if (url.searchParams.has('atlas') || nav.clusterId || nav.activePersonId) url.searchParams.set('atlas', 'svg');
      if (nav.clusterId) url.searchParams.set('cluster', nav.clusterId);
      else url.searchParams.delete('cluster');
      if (nav.level === 'l2' && nav.activePersonId) url.searchParams.set('person', nav.activePersonId);
      else url.searchParams.delete('person');
      const savedIndex = window.history.state?.g09Spatial === true &&
        Number.isInteger(window.history.state.index)
        ? window.history.state.index as number
        : 0;
      window.history.replaceState({
        g09Spatial: true,
        index: savedIndex,
        g09ReturnMode: window.history.state?.g09ReturnMode,
        pose,
        nav,
        camera: cameraRef.current,
      }, '', url.toString());
      historyIndexRef.current = savedIndex;
      if (nav.level === 'l2' && nav.activePersonId) {
        const initialPerson = persons.find(person => person.id === nav.activePersonId) ?? null;
        onSelectPerson(initialPerson, initialPerson?.id ?? null, nav.pathTargetId);
      }
      return;
    }

    if (suppressNextHistoryPushRef.current) {
      suppressNextHistoryPushRef.current = false;
      return;
    }

    url.searchParams.set('atlas', 'svg');
    if (nav.clusterId) url.searchParams.set('cluster', nav.clusterId);
    else url.searchParams.delete('cluster');
    if (nav.level === 'l2' && nav.activePersonId) url.searchParams.set('person', nav.activePersonId);
    else url.searchParams.delete('person');

    const currentState = window.history.state?.g09Spatial === true ? window.history.state : null;
    const sameNavigation = currentState?.nav &&
      currentState.nav.level === nav.level &&
      currentState.nav.clusterId === nav.clusterId &&
      currentState.nav.extent === nav.extent &&
      currentState.nav.activePersonId === nav.activePersonId;
    if (sameNavigation && !replaceNextHistoryEntryRef.current) {
      window.history.replaceState({
        ...currentState,
        pose,
        nav,
        camera: cameraRef.current,
      }, '', url.toString());
      return;
    }
    const nextIndex = replaceNextHistoryEntryRef.current
      ? historyIndexRef.current
      : historyIndexRef.current + 1;
    if (replaceNextHistoryEntryRef.current) {
      replaceNextHistoryEntryRef.current = false;
      window.history.replaceState({ g09Spatial: true, index: nextIndex, nav, pose, camera: cameraRef.current }, '', url.toString());
    } else {
      historyIndexRef.current = nextIndex;
      window.history.pushState({ g09Spatial: true, index: nextIndex, nav, pose, camera: cameraRef.current }, '', url.toString());
    }
  }, [nav.level, nav.clusterId, nav.extent, nav.activePersonId, onSelectPerson, persons]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = (event: PopStateEvent) => {
      if (atlasModeFromUrl(new URLSearchParams(window.location.search)) === 'classic') return;
      const saved = event.state?.g09Spatial ? event.state : null;
      suppressNextHistoryPushRef.current = true;
      if (saved?.nav) {
        const restoredNav = saved.nav as SpatialNavState;
        const currentNav = navRef.current;
        historyIndexRef.current = Number.isInteger(saved.index) ? saved.index : 0;
        if (currentNav.level === 'l2' && restoredNav.level !== 'l2') {
          pendingFocusRef.current = lastPersonOpenerRef.current ??
            (restoredNav.level === 'l0' ? '[data-g09-anchor="adam"]' : '[data-g09-back]');
            } else if (currentNav.level === 'l1' && restoredNav.level === 'l0') {
          pendingFocusRef.current = lastClusterOpenerRef.current ?? '[data-g09-anchor="adam"]';
        } else if (restoredNav.level === 'l1') {
          pendingFocusRef.current = '[data-g09-back]';
        }
        if (saved.camera && Number.isFinite(saved.camera.zoom)) {
          skipNextAutoFitRef.current = true;
          setCamera(saved.camera as SpatialCamera);
        }
        if (saved.pose) setPose(readAtlasView(saved.pose, false));
        setNav(restoredNav);
        const person = restoredNav.level === 'l2' && restoredNav.activePersonId
          ? persons.find(item => item.id === restoredNav.activePersonId) ?? null
          : null;
        onSelectPerson(person, person?.id ?? null, restoredNav.pathTargetId);
        return;
      }

      // External/legacy history entry: recover the public URL state without inventing L2 data.
      const params = new URLSearchParams(window.location.search);
      const nextPersonId = params.get('person');
      const nextPerson = nextPersonId ? persons.find(p => p.id === nextPersonId) ?? null : null;
      historyIndexRef.current = 0;
      skipNextAutoFitRef.current = false;
      setNav(spatialEntryFromUrl(params, nextPerson?.id ?? null));
      onSelectPerson(nextPerson, nextPerson?.id ?? null);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [onSelectPerson, persons]);

  const [leftOpen, setLeftOpen] = useState(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 1200 && window.innerHeight >= 520,
  );
  const [rightOpen, setRightOpen] = useState(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 1200 && window.innerHeight >= 520,
  );
  const [showOutsideList, setShowOutsideList] = useState(false);

  // Search state synced neatly inside the navigator
  const [query, setQuery] = useState('');
  const [searchCursor, setSearchCursor] = useState(-1);
  const searchResults = useMemo(() => searchGenealogyPeople(persons, query), [persons, query]);
  const visibleSearchResults = useMemo(() => searchResults.slice(0, 6), [searchResults]);
  const searchListId = 'g09-spatial-search-results';
  const activeSearchOptionId =
    query.trim() && searchCursor >= 0 && visibleSearchResults[searchCursor]
      ? `g09-search-opt-${visibleSearchResults[searchCursor].person.id}`
      : undefined;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const topbarRef = useRef<HTMLElement | null>(null);
  const searchListRef = useRef<HTMLUListElement | null>(null);

  useEffect(() => {
    if (!activeSearchOptionId || !searchListRef.current) return;
    const activeEl = searchListRef.current.querySelector<HTMLElement>(`#${CSS.escape(activeSearchOptionId)}`);
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeSearchOptionId, searchCursor]);
  const [stageSize, setStageSize] = useState({ width: 920, height: 680 });
  const [workspaceHeight, setWorkspaceHeight] = useState(680);
  const [stageMeasured, setStageMeasured] = useState(false);
  const [camera, setCamera] = useState<SpatialCamera>(() => {
    const saved = typeof window !== 'undefined' && window.history.state?.g09Spatial === true ? window.history.state.camera : null;
    return saved && Number.isFinite(saved.zoom) ? saved as SpatialCamera : { x: 460, y: 60, zoom: 0.64 };
  });
  const view = useMemo(() => atlasProjection(relief ? yaw : 0, relief ? tilt : 0), [relief, yaw, tilt]);
  const cameraRef = useRef(camera);
  const poseRef = useRef(pose);
  const projectionRef = useRef(view);
  const yawInput = useRef<HTMLInputElement>(null);
  const tiltInput = useRef<HTMLInputElement>(null);
  const sceneGroup = useRef<SVGGElement>(null);
  const namesLayer = useRef<SVGGElement>(null);
  const names = useRef<ReturnType<typeof starPainter> | null>(null);
  const highlighted = useRef<string | undefined>(undefined);
  const showPose = useCallback(() => {
    const { back } = projectionRef.current;
    const group = sceneGroup.current;
    if (!group) return;
    group.style.setProperty('--g09-dx', back.x.toFixed(5) + 'px');
    group.style.setProperty('--g09-dy', back.y.toFixed(5) + 'px');
    group.dataset.g09Light = back.x < 0 ? 'warm' : 'shade';
    showAngle(yawInput.current, poseRef.current.yaw);
    showAngle(tiltInput.current, poseRef.current.tilt);
  }, []);
  const gestureFrame = useRef(0);
  const settleTimer = useRef(0);
  const zoomLabel = useRef<HTMLSpanElement>(null);
  const mapWindow = useRef<SVGPolygonElement>(null);
  const cancelGesture = useCallback(() => {
    cancelAnimationFrame(gestureFrame.current);
    window.clearTimeout(settleTimer.current);
    gestureFrame.current = settleTimer.current = 0;
  }, []);
  useLayoutEffect(() => {
    // Programmatic navigation, viewport changes and Back supersede a gesture.
    cameraRef.current = camera;
    return cancelGesture;
  }, [camera, cancelGesture]);

  useLayoutEffect(() => {
    poseRef.current = pose;
    projectionRef.current = view;
    showPose();
  }, [pose, view, showPose]);

  // Flush pending gestures before leaving. A mode switch can unmount the
  // scene before its debounced commit and does not fire pagehide.
  const saveView = useCallback(() => {
    const current = window.history.state;
    if (current?.g09Spatial !== true || current.index !== historyIndexRef.current) return;
    window.history.replaceState({ ...current, camera: cameraRef.current, pose: poseRef.current }, '', window.location.href);
  }, []);

  useEffect(() => {
    saveView();
    window.addEventListener('pagehide', saveView);
    return () => window.removeEventListener('pagehide', saveView);
  }, [camera, pose, nav, saveView]);

  const stageMode: SpatialStageMode =
    stageSize.width < 680
      ? 'portrait'
      : workspaceHeight < 480
        ? 'landscape'
        : 'desktop';

  // The compact stepper consumes height. Measure again in the same layout
  // cycle when the mode changes so the first painted viewBox is the real one.
  useLayoutEffect(() => {
    const el = stageRef.current;
    const ws = workspaceRef.current;
    const tb = topbarRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize(current => current.width === rect.width && current.height === rect.height
          ? current : { width: rect.width, height: rect.height });
        setStageMeasured(true);
      }
      if (ws) {
        const wsRect = ws.getBoundingClientRect();
        if (wsRect.height > 0) setWorkspaceHeight(wsRect.height);
      }
      if (tb) {
        const appRoot = el.closest<HTMLElement>('.genealogy-app');
        if (appRoot) {
          appRoot.style.setProperty('--g09-topbar-h', `${Math.ceil(tb.getBoundingClientRect().height)}px`);
        }
      }
    };
    let prevNarrow =
      typeof window !== 'undefined' ? window.innerWidth < 1200 || window.innerHeight < 520 : false;
    const handleWindowResize = () => {
      const nextNarrow = window.innerWidth < 1200 || window.innerHeight < 520;
      if (nextNarrow && !prevNarrow) {
        setLeftOpen(false);
        setRightOpen(false);
      }
      prevNarrow = nextNarrow;
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    if (ws) ro.observe(ws);
    if (tb) ro.observe(tb);
    window.addEventListener('resize', handleWindowResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', handleWindowResize);
    };
  }, [stageMode]);

  const isCompactStage = stageMode === 'portrait';
  const isLandscapeStage = stageMode === 'landscape';

  useEffect(() => {
    if (!leftOpen && !rightOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (window.innerWidth >= 1200 && window.innerHeight >= 520) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest('.g09-left-rail') ||
        target.closest('.g09-right-rail') ||
        target.closest('[data-g09-era-toggle]') ||
        target.closest('[data-g09-nav-toggle]')
      ) {
        return;
      }
      if (leftOpen) setLeftOpen(false);
      if (rightOpen) setRightOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [leftOpen, rightOpen]);

  const sceneData = useMemo(
    () => resolveSpatialScene(persons, showLineage, stageMode),
    [persons, showLineage, stageMode],
  );
  const legalFinalRelation = useMemo(
    () => relations.find(r => r.kind === 'legal-parent' && r.from === 'joseph_nt' && r.to === 'jesus') ?? null,
    [relations],
  );
  const activeCluster: ResolvedSpatialCluster | null = useMemo(
    () => {
      const cluster = sceneData.clusters.find(c => c.id === nav.clusterId);
      if (!cluster) return null;
      if (cluster.l1Kind === 'abraham-family' && nav.extent === 'full') {
        return { ...cluster, l1Kind: 'cluster-branch' as const, label: 'Род Авраама', subtitle: 'Ветвь от Исаака' };
      }
      return cluster;
    },
    [nav.clusterId, nav.extent, sceneData.clusters],
  );

  const tribesScene = useMemo(
    () => (activeCluster?.l1Kind === 'tribes-12' ? buildTribes12Scene(persons, relations, stageMode) : null),
    [activeCluster, persons, relations, stageMode],
  );
  const abrahamLayoutMode: 'desktop' | 'compact' | 'landscape' = isLandscapeStage
    ? 'landscape'
    : isCompactStage
      ? 'compact'
      : 'desktop';
  const abrahamScene = useMemo(
    () => (activeCluster?.l1Kind === 'abraham-family' ? buildAbrahamFamilyScene(persons, relations, abrahamLayoutMode) : null),
    [activeCluster, persons, relations, abrahamLayoutMode],
  );
  const branchScene = useMemo(
    () =>
      activeCluster && activeCluster.l1Kind !== 'tribes-12' && activeCluster.l1Kind !== 'abraham-family'
        ? buildClusterBranchScene(activeCluster, persons, stageMode, relations)
        : null,
    [activeCluster, persons, stageMode, relations],
  );
  // A large branch is re-painted while panning. Index the source notes
  // once per scene, independently of camera updates.
  const branchNotes = useMemo(() => {
    const notes = new Map<string, { label: string; caption?: string }>();
    if (!branchScene || branchScene.mode !== 'grid') return notes;
    const names = new Map(branchScene.cards.map(card => [card.person.id, card.person.name.ru]));
    for (const edge of branchScene.edges) {
      const evidence = edge.relation?.evidence;
      const parent = names.get(edge.fromId);
      if (edge.role === 'legal' && parent) {
        // Keep the relationship visible on narrow cards, with the full
        // disambiguated name available to assistive technology.
        notes.set(edge.toId, {
          label: `${parent} · по закону`,
          caption: `${parent.split(' (')[0]} · по закону`,
        });
      } else if (evidence?.confidence === 'disputed') {
        notes.set(edge.toId, { label: `${parent} · спорная связь` });
      } else if (!notes.has(edge.toId) && evidence?.refsStatus === 'relation-level-review-pending') {
        notes.set(edge.toId, { label: 'Ссылки проверяются' });
      }
    }
    return notes;
  }, [branchScene]);
  const activeClusterMemberIds = useMemo(
    () => new Set(activeCluster?.members.map(m => m.id) ?? []),
    [activeCluster],
  );

  const focusIds = useMemo(() => {
    const target = activeId ?? nav.activePersonId;
    return target ? computeFocusLineage(persons, target) : null;
  }, [activeId, nav.activePersonId, persons]);

  // Compute scene world bounding box for Fit & Minimap
  const sceneBounds = useMemo(() => {
    if (sceneLevel === 'l1' && activeCluster) {
      if (tribesScene) {
        return tribesScene.bounds;
      }
      if (abrahamScene) {
        return abrahamScene.bounds;
      }
      if (branchScene) {
        return branchScene.bounds;
      }
    }
    return sceneData.bounds;
  }, [sceneLevel, activeCluster, tribesScene, abrahamScene, branchScene, sceneData.bounds]);

  // The screen camera may be zoomed or panned. Fit the full world to the
  // SVG viewBox for paper, without mutating the user's camera or imposing a
  // minimum gesture zoom on a narrow phone.
  const printScale = Math.min(
    stageSize.width / Math.max(1, sceneBounds.maxX - sceneBounds.minX),
    stageSize.height / Math.max(1, sceneBounds.maxY - sceneBounds.minY),
  ) * 0.97;
  const printX = (stageSize.width - (sceneBounds.minX + sceneBounds.maxX) * printScale) / 2;
  const printY = (stageSize.height - (sceneBounds.minY + sceneBounds.maxY) * printScale) / 2;

  const computeSceneCamera = useCallback(() => {
    const compactBranchFit =
      sceneLevel === 'l1' &&
      stageMode === 'desktop' &&
      Boolean(branchScene) &&
      sceneBounds.maxY - sceneBounds.minY <= 1450;
    const l0FitMode: SpatialStageMode | 'fit' =
      sceneLevel === 'l0'
        ? stageMode
        : isLandscapeStage && (abrahamScene?.landscapeLayout || tribesScene?.landscapeLayout || branchScene)
          ? 'landscape'
          : isCompactStage && (tribesScene || abrahamScene || branchScene)
            ? 'portrait'
            : branchScene && !compactBranchFit
              ? 'desktop'
              : 'fit';
    const topPad = stageMode === 'desktop' ? 10 : 14;
    const bottomPad = stageMode === 'desktop' ? (compactBranchFit ? 18 : 10) : 14;
    return fitBoundsToViewport(sceneBounds, stageSize.width, stageSize.height, topPad, bottomPad, l0FitMode);
  }, [sceneBounds, stageSize.width, stageSize.height, stageMode, sceneLevel, isCompactStage, isLandscapeStage, tribesScene, abrahamScene, branchScene]);

  const fitCurrentScene = useCallback(() => {
    setCamera(computeSceneCamera());
  }, [computeSceneCamera]);

  // Auto-fit ONLY on first measured stage, or when sceneLevel / clusterId / stageMode / filter switches
  // (and skip when Back restored a saved camera), so rail toggles or L2 drawer never overwrite pan/zoom.
  const skipNextAutoFitRef = useRef(typeof window !== 'undefined' && window.history.state?.g09Spatial === true && Number.isFinite(window.history.state.camera?.zoom));
  const lastFitKeyRef = useRef<string | null>(null);
  const lastClusterOpenerRef = useRef<string | null>(null);
  const lastPersonOpenerRef = useRef<string | null>(
    nav.level === 'l2' && nav.activePersonId
      ? sceneData.anchors.some(anchor => anchor.id === nav.activePersonId)
        ? `[data-g09-anchor="${nav.activePersonId}"]`
        : '[data-g09-nav-toggle]'
      : null,
  );
  const pendingFocusRef = useRef<string | null>(null);
  const pendingNavigateCameraIdRef = useRef<string | null>(null);
  const lastHandledNavSeqRef = useRef<number>(0);

  useLayoutEffect(() => {
    if (!stageMeasured) return;
    const fitKey = `${sceneLevel}:${nav.clusterId ?? ''}:${stageMode}:${sceneLevel === 'l1' ? showLineage : 'all'}${nav.extent ?? ''}`;
    if (lastFitKeyRef.current === fitKey) {
      skipNextAutoFitRef.current = false;
      return;
    }
    lastFitKeyRef.current = fitKey;
    if (skipNextAutoFitRef.current) {
      skipNextAutoFitRef.current = false;
      return;
    }
    setCamera(computeSceneCamera());
  }, [stageMeasured, sceneLevel, nav.clusterId, nav.extent, stageMode, showLineage, computeSceneCamera]);

  useLayoutEffect(() => {
    const selector = pendingFocusRef.current;
    if (!selector) return;
    const root = stageRef.current?.closest('.g09-spatial');
    const target = root?.querySelector<HTMLElement | SVGElement>(selector);
    if (target) {
      target.focus({ preventScroll: true });
      pendingFocusRef.current = null;
    }
  }, [nav.level, sceneLevel, nav.clusterId, camera.x, camera.y]);

  useEffect(() => {
    if (!stageMeasured || !tourPersonId) return;
    if (sceneLevel === 'l0') {
      const anchor = sceneData.anchors.find(a => a.id === tourPersonId);
      if (anchor) {
        const z = Math.max(cameraRef.current.zoom, 0.78);
        setCamera({
          x: stageSize.width / 2 - (anchor.x + anchor.w / 2) * z,
          y: stageSize.height * 0.44 - (anchor.y + anchor.h / 2) * z,
          zoom: z,
        });
        return;
      }
      const parentCluster = sceneData.clusters.find(c =>
        c.members.some(m => m.id === tourPersonId),
      );
      if (parentCluster) {
        const z = Math.max(cameraRef.current.zoom, 0.72);
        setCamera({
          x: stageSize.width / 2 - (parentCluster.x + parentCluster.w / 2) * z,
          y: stageSize.height * 0.44 - (parentCluster.y + parentCluster.h / 2) * z,
          zoom: z,
        });
      }
    } else if (sceneLevel === 'l1') {
      const targetSon = tribesScene?.sons.find(s => s.id === tourPersonId);
      const targetFam = abrahamScene?.placements.find(p => p.person.id === tourPersonId);
      const targetCard = branchScene?.cards.find(c => c.person.id === tourPersonId);
      const rect = targetSon ?? targetFam ?? targetCard;
      if (rect) {
        const z = Math.max(cameraRef.current.zoom, 0.82);
        setCamera({
          x: stageSize.width / 2 - (rect.x + rect.w / 2) * z,
          y: stageSize.height * 0.44 - (rect.y + rect.h / 2) * z,
          zoom: z,
        });
      }
    }
  }, [
    tourPersonId,
    stageMeasured,
    sceneLevel,
    stageSize.width,
    stageSize.height,
    sceneData.anchors,
    sceneData.clusters,
    tribesScene,
    abrahamScene,
    branchScene,
  ]);

  const centerCameraOnScenePerson = useCallback(
    (personId: string): { found: boolean; selector: string | null } => {
      const targetCenterX = stageSize.width >= 900 ? stageSize.width * 0.36 : stageSize.width * 0.5;
      const targetCenterY = stageSize.width >= 640 ? stageSize.height * 0.44 : stageSize.height * 0.28;
      if (sceneLevel === 'l0') {
        const anchor = sceneData.anchors.find(a => a.id === personId);
        if (anchor) {
          const z = Math.max(cameraRef.current.zoom, 0.85);
          setCamera({
            x: targetCenterX - (anchor.x + anchor.w / 2) * z,
            y: targetCenterY - (anchor.y + anchor.h / 2) * z,
            zoom: z,
          });
          return { found: true, selector: `[data-g09-anchor="${personId}"]` };
        }
        return { found: false, selector: null };
      }
      const targetSon = tribesScene?.sons.find(s => s.id === personId);
      const targetFam = abrahamScene?.placements.find(p => p.person.id === personId);
      const targetCard = branchScene?.cards.find(c => c.person.id === personId);
      const rect = targetSon ?? targetFam ?? targetCard;
      if (rect) {
        const z = Math.max(cameraRef.current.zoom, 0.85);
        setCamera({
          x: targetCenterX - (rect.x + rect.w / 2) * z,
          y: targetCenterY - (rect.y + rect.h / 2) * z,
          zoom: z,
        });
        const selector = targetSon
          ? `[data-g09-tribe-son="${personId}"]`
          : targetFam
            ? `[data-g09-family-person="${personId}"]`
            : `[data-g09-card="${personId}"]`;
        return { found: true, selector };
      }
      return { found: false, selector: null };
    },
    [sceneLevel, stageSize.width, stageSize.height, sceneData.anchors, tribesScene, abrahamScene, branchScene],
  );

  useEffect(() => {
    if (!stageMeasured || !navigateTarget) return;
    if (navigateTarget.seq === lastHandledNavSeqRef.current) return;
    lastHandledNavSeqRef.current = navigateTarget.seq;

    const targetId = navigateTarget.id;
    const hit = centerCameraOnScenePerson(targetId);
    if (hit.found) {
      lastPersonOpenerRef.current = hit.selector;
      setNav(curr => (curr.activePersonId === targetId ? curr : { ...curr, activePersonId: targetId, pathTargetId: undefined }));
      return;
    }

    const abrahamCluster = sceneData.clusters.find(
      c => c.id === 'abraham-descendants' && c.admittedCount > 0 && c.id !== nav.clusterId,
    );
    const abrahamPlacementsHit = abrahamCluster
      ? buildAbrahamFamilyScene(persons, relations, abrahamLayoutMode).placements.some(p => p.person.id === targetId)
      : false;
    const candidateClusters = sceneData.clusters.filter(
      c => c.admittedCount > 0 && c.id !== nav.clusterId && c.members.some(m => m.id === targetId),
    );
    const activeAnchorPriority =
      candidateClusters.find(c => c.anchorId === nav.activePersonId) ??
      (abrahamPlacementsHit && nav.activePersonId === 'abram' ? abrahamCluster : undefined);
    const specializedTribes = candidateClusters.find(c => c.l1Kind === 'tribes-12');
    const narrowCluster = [...candidateClusters]
      .filter(c => c.id !== 'abraham-descendants' && c.id !== 'nations-of-noah')
      .sort((a, b) => a.admittedCount - b.admittedCount)[0];
    const targetCluster =
      activeAnchorPriority ??
      specializedTribes ??
      narrowCluster ??
      (abrahamPlacementsHit ? abrahamCluster : undefined) ??
      [...candidateClusters].sort((a, b) => a.admittedCount - b.admittedCount)[0];
    if (targetCluster) {
      skipNextAutoFitRef.current = true;
      lastFitKeyRef.current = `l1:${targetCluster.id}:${stageMode}:${showLineage}`;
      pendingNavigateCameraIdRef.current = targetId;
      lastClusterOpenerRef.current = `[data-g09-cluster-node="${targetCluster.id}"]`;
      lastPersonOpenerRef.current = '[data-g09-back]';
      setNav(curr => pushPersonNav(pushClusterNav(curr, targetCluster.id, cameraRef.current), targetId, cameraRef.current));
      return;
    }

    if (sceneLevel === 'l1') {
      const l0Anchor = sceneData.anchors.find(a => a.id === targetId);
      if (l0Anchor) {
        skipNextAutoFitRef.current = true;
        lastFitKeyRef.current = `l0::${stageMode}`;
        pendingNavigateCameraIdRef.current = targetId;
        lastPersonOpenerRef.current = `[data-g09-anchor="${targetId}"]`;
        setNav(curr => ({
          level: 'l2',
          clusterId: null,
          activePersonId: targetId,
          history: [
            ...curr.history,
            { level: 'l0', clusterId: null, activePersonId: null, camera: cameraRef.current },
          ],
        }));
      }
    }
  }, [
    navigateTarget,
    stageMeasured,
    centerCameraOnScenePerson,
    sceneData.clusters,
    sceneData.anchors,
    nav.clusterId,
    nav.activePersonId,
    persons,
    relations,
    abrahamLayoutMode,
    sceneLevel,
    stageMode,
    showLineage,
  ]);

  useEffect(() => {
    const pendingId = pendingNavigateCameraIdRef.current;
    if (!stageMeasured || !pendingId) return;
    const hit = centerCameraOnScenePerson(pendingId);
    if (hit.found) {
      lastPersonOpenerRef.current = hit.selector;
      pendingNavigateCameraIdRef.current = null;
    } else if (sceneLevel === 'l1' && (tribesScene || abrahamScene || branchScene)) {
      pendingNavigateCameraIdRef.current = null;
      setCamera(computeSceneCamera());
    }
  }, [stageMeasured, sceneLevel, tribesScene, abrahamScene, branchScene, centerCameraOnScenePerson, computeSceneCamera]);

  // Actions
  const handleEnterCluster = useCallback(
    (cluster: ResolvedSpatialCluster, openerSelector?: string) => {
      if (cluster.admittedCount === 0) return;
      skipNextAutoFitRef.current = false;
      lastClusterOpenerRef.current = openerSelector ?? `[data-g09-cluster-node="${cluster.id}"]`;
      pendingFocusRef.current = '[data-g09-back]';
      onSelectPerson(null, null);
      if (stageMode !== 'desktop') {
        setLeftOpen(false);
        setRightOpen(false);
        const topRect = topbarRef.current?.getBoundingClientRect();
        if (topRect && topRect.top < 0) {
          stageRef.current?.closest('.g09-spatial')?.scrollIntoView({ block: 'start', behavior: 'instant' });
        }
      }
      setNav(curr => pushClusterNav(curr, cluster.id, cameraRef.current));
    },
    [onSelectPerson, stageMode],
  );

  const handleOpenPerson = useCallback(
    (person: Person, openerSelector?: string, openerEl?: HTMLElement | SVGElement | null, pathTargetId?: string) => {
      if (openerEl) {
        try {
          openerEl.focus({ preventScroll: true });
        } catch {
          // Ignore focus errors on detached nodes
        }
      }
      lastPersonOpenerRef.current = openerSelector ?? null;
      setNav(curr => ({ ...pushPersonNav(curr, person.id, cameraRef.current), pathTargetId }));
      onSelectPerson(person, person.id, pathTargetId);
    },
    [onSelectPerson],
  );

  const handleBack = useCallback(() => {
    if (historyIndexRef.current > 0 && typeof window !== 'undefined') {
      const { next } = popSpatialBack(nav);
      if (nav.level === 'l2') {
        pendingFocusRef.current = lastPersonOpenerRef.current ??
          (next.level === 'l0' ? '[data-g09-anchor="adam"]' : '[data-g09-back]');
      } else if (nav.level === 'l1') {
        pendingFocusRef.current = next.level === 'l0'
          ? lastClusterOpenerRef.current ?? '[data-g09-anchor="adam"]'
          : '[data-g09-back]';
      }
      window.history.back();
      return;
    }
    if (nav.history.length === 0) {
      onSelectPerson(null, null);
      replaceNextHistoryEntryRef.current = true;
      setNav(createInitialSpatialState());
      return;
    }
    const { next, restoredCamera } = popSpatialBack(nav);
    replaceNextHistoryEntryRef.current = true;
    skipNextAutoFitRef.current = Boolean(restoredCamera);
    if (nav.level === 'l2') {
      pendingFocusRef.current =
        lastPersonOpenerRef.current ??
        (next.level === 'l0' ? '[data-g09-anchor="adam"]' : '[data-g09-back]');
    } else {
      pendingFocusRef.current =
        next.level === 'l0'
          ? lastClusterOpenerRef.current ?? '[data-g09-anchor="adam"]'
          : '[data-g09-back]';
    }
    setNav(next);
    if (restoredCamera) setCamera(restoredCamera);
    if (next.activePersonId) {
      const p = persons.find(item => item.id === next.activePersonId) ?? null;
      onSelectPerson(p, next.activePersonId);
    } else {
      onSelectPerson(null, null);
    }
  }, [nav, persons, onSelectPerson]);

  const handleResetOverview = useCallback(() => {
    onSelectPerson(null, null);
    setQuery('');
    if (stageMode !== 'desktop') {
      setLeftOpen(false);
      setRightOpen(false);
    }
    lastFitKeyRef.current = `l0::${stageMode}`;
    setNav(createInitialSpatialState());
    setCamera(
      fitBoundsToViewport(
        sceneData.bounds,
        stageSize.width,
        stageSize.height,
        stageMode === 'desktop' ? 20 : 14,
        stageMode === 'desktop' ? 20 : 14,
        stageMode,
      ),
    );
  }, [onSelectPerson, sceneData.bounds, stageSize.width, stageSize.height, stageMode]);

  const handleJumpToJesus = useCallback(() => {
    onSelectPerson(null, null);
    setNav(createInitialSpatialState());
    const jesus = sceneData.anchors.find(a => a.id === 'jesus');
    const solomon = sceneData.anchors.find(a => a.id === 'solomon');
    if (jesus) {
      const z = stageMode === 'landscape' ? Math.max(0.84, Math.min(1.06, (stageSize.height - 36) / 238)) : 0.88;
      const focusX = solomon && stageMode === 'landscape'
        ? (solomon.x + solomon.w + jesus.x + jesus.w) / 2
        : jesus.x + jesus.w / 2;
      const focusY = stageMode === 'landscape'
        ? (sceneData.bounds.minY + sceneData.bounds.maxY) / 2
        : jesus.y + jesus.h / 2 - 36;
      setCamera({
        x: stageSize.width / 2 - focusX * z,
        y: stageSize.height / 2 - focusY * z,
        zoom: z,
      });
      pendingFocusRef.current = '[data-g09-legal-spine="solomon-jesus"]';
    }
  }, [onSelectPerson, sceneData.anchors, sceneData.bounds, stageMode, stageSize.width, stageSize.height]);

  const handleSelectEra = useCallback(
    (anchorId: string) => {
      const anchor = sceneData.anchors.find(a => a.id === anchorId);
      if (!anchor) return;
      lastPersonOpenerRef.current = `[data-g09-anchor="${anchorId}"]`;
      onSelectPerson(anchor.person, anchor.id);
      if (stageMode !== 'desktop') {
        setLeftOpen(false);
        setRightOpen(false);
      }
      setNav(createInitialSpatialState());
      const targetZoom = Math.max(0.72, Math.min(1.05, stageSize.width / 1180));
      setCamera({
        x: stageSize.width / 2 - (anchor.x + anchor.w / 2) * targetZoom,
        y: stageSize.height / 2 - (anchor.y + anchor.h / 2) * targetZoom,
        zoom: targetZoom,
      });
    },
    [sceneData.anchors, onSelectPerson, stageSize.width, stageSize.height, stageMode],
  );

  const handleChooseSearchPerson = useCallback(
    (person: Person) => {
      setQuery('');
      setSearchCursor(-1);
      if (stageMode !== 'desktop') {
        setLeftOpen(false);
        setRightOpen(false);
      }
      const anchor = sceneData.anchors.find(a => a.id === person.id);
      const openerSelector = anchor
        ? `[data-g09-anchor="${person.id}"]`
        : '[data-g09-nav-toggle]';
      handleOpenPerson(person, openerSelector);
      if (sceneLevel === 'l0') {
        const z = 0.88;
        if (anchor) {
          setCamera({
            x: stageSize.width / 2 - (anchor.x + anchor.w / 2) * z,
            y: stageSize.height / 2 - (anchor.y + anchor.h / 2) * z,
            zoom: z,
          });
        } else {
          const parentCluster = sceneData.clusters.find(c =>
            c.members.some(m => m.id === person.id),
          );
          if (parentCluster) {
            const fitZ = Math.max(cameraRef.current.zoom, 0.72);
            setCamera({
              x: stageSize.width / 2 - (parentCluster.x + parentCluster.w / 2) * fitZ,
              y: stageSize.height / 2 - (parentCluster.y + parentCluster.h / 2) * fitZ,
              zoom: fitZ,
            });
          }
        }
      } else if (sceneLevel === 'l1') {
        const targetSon = tribesScene?.sons.find(s => s.id === person.id);
        const targetFam = abrahamScene?.placements.find(p => p.person.id === person.id);
        const targetCard = branchScene?.cards.find(c => c.person.id === person.id);
        const rect = targetSon ?? targetFam ?? targetCard;
        if (rect) {
          const z = Math.max(cameraRef.current.zoom, 0.82);
          setCamera({
            x: stageSize.width / 2 - (rect.x + rect.w / 2) * z,
            y: stageSize.height / 2 - (rect.y + rect.h / 2) * z,
            zoom: z,
          });
        }
      }
    },
    [
      handleOpenPerson,
      sceneData.anchors,
      sceneData.clusters,
      sceneLevel,
      tribesScene,
      abrahamScene,
      branchScene,
      stageSize.width,
      stageSize.height,
      stageMode,
    ],
  );

  // Sync external close of DetailPanel / RelationshipInspector with our nav stack when in L2
  const previousDrawerOpenRef = useRef(hasActiveDrawer);
  useEffect(() => {
    const wasOpen = previousDrawerOpenRef.current;
    previousDrawerOpenRef.current = hasActiveDrawer;
    // Initial L2 restoration precedes the parent drawer render. Only an actual
    // open-to-closed transition represents a user closing the drawer.
    if (wasOpen && !hasActiveDrawer && nav.level === 'l2') {
      const { next, restoredCamera } = popSpatialBack(nav);
      // A direct-entry drawer has no preceding browser record. Replace it
      // in place, keeping the already measured view behind the drawer.
      if (historyIndexRef.current === 0) replaceNextHistoryEntryRef.current = true;
      skipNextAutoFitRef.current = Boolean(restoredCamera);
      if (
        typeof document !== 'undefined' &&
        (document.activeElement === document.body || !document.activeElement)
      ) {
        pendingFocusRef.current =
          lastPersonOpenerRef.current ??
          (next.level === 'l0' && nav.activePersonId ? `[data-g09-anchor="${CSS.escape(nav.activePersonId)}"]` : '[data-g09-back]');
      }
      setNav(next);
      if (restoredCamera) setCamera(restoredCamera);
    }
  }, [hasActiveDrawer, nav]);

  // Minimap viewport box calculation
  const minimapTransform = useMemo(() => {
    const mw = 196;
    const mh = 122;
    const bw = Math.max(1, sceneBounds.maxX - sceneBounds.minX);
    const bh = Math.max(1, sceneBounds.maxY - sceneBounds.minY);
    const s = Math.min((mw - 16) / bw, (mh - 16) / bh);
    const ox = (mw - bw * s) / 2 - sceneBounds.minX * s;
    const oy = (mh - bh * s) / 2 - sceneBounds.minY * s;

    return { mw, mh, s, ox, oy };
  }, [sceneBounds]);

  // Paint only the world matrix, overview rectangle and scale between
  // events. Commit React, location and history once the gesture settles.
  const commitGesture = useCallback(() => {
    if (!gestureFrame.current && !settleTimer.current) return;
    cancelGesture();
    setCamera(cameraRef.current);
    setPose(poseRef.current);
  }, [cancelGesture]);

  const schedulePaint = useCallback(() => {
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(commitGesture, 96);
    if (gestureFrame.current) return;
    gestureFrame.current = requestAnimationFrame(() => {
      gestureFrame.current = 0;
      const group = sceneGroup.current;
      const svg = group?.ownerSVGElement;
      if (!svg || !group) return;
      const c = cameraRef.current;
      group.getAnimations?.().forEach(animation => animation.cancel());
      const projection = projectionRef.current;
      if (poseRef.current !== pose) showPose();
      group.setAttribute('transform', projection.transform(c, stageSize));
      svg.dataset.g09CameraX = String(Math.round(c.x));
      svg.dataset.g09CameraY = String(Math.round(c.y));
      svg.dataset.g09CameraZoom = c.zoom.toFixed(3);
      svg.dataset.g09Detail = c.zoom < FAR_ZOOM ? 'stars' : 'cards';
      if (c.zoom < FAR_ZOOM) names.current?.paint(projection, c, highlighted.current);
      if (zoomLabel.current) zoomLabel.current.textContent = Math.round(c.zoom * 100) + '%';
      const box = mapWindow.current;
      if (box) box.setAttribute('points', projection.mapWindow(c, stageSize, minimapTransform));
    });
  }, [commitGesture, minimapTransform, stageSize, showPose, pose]);

  const rotate = useCallback((turn: number, pitch: number) => {
    const previous = poseRef.current;
    if (!previous.relief || (previous.yaw === turn && previous.tilt === pitch)) return;
    poseRef.current = { relief: true, yaw: turn, tilt: pitch };
    projectionRef.current = atlasProjection(turn, pitch);
    schedulePaint();
  }, [schedulePaint]);

  const moveCamera = useCallback((update: (c: SpatialCamera) => SpatialCamera) => {
    const next = update(cameraRef.current);
    const { width, height } = stageSize;
    // Keep at least a strip of the world reachable after a long fling.
    const inset = Math.min(48, width / 4, height / 4);
    next.x = Math.min(width - inset - sceneBounds.minX * next.zoom,
      Math.max(inset - sceneBounds.maxX * next.zoom, next.x));
    next.y = Math.min(height - inset - sceneBounds.minY * next.zoom,
      Math.max(inset - sceneBounds.maxY * next.zoom, next.y));
    cameraRef.current = next;
    schedulePaint();
  }, [schedulePaint, sceneBounds, stageSize]);

  // Touch coordinates stay in CSS pixels. Implicit capture keeps simple taps on
  // the original person. Only a drag or pinch suppresses the follow-up click.
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const suppressTap = useRef(false);
  const pressedName = useRef<string | undefined>(undefined);
  const moveTouch = useCallback((e: ReactPointerEvent<SVGSVGElement>) => {
    const points = touches.current;
    const prev = points.get(e.pointerId);
    if (!prev) return;
    const next = { x: e.clientX, y: e.clientY };
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    if (!suppressTap.current && Math.hypot(dx, dy) < 6) return;
    suppressTap.current = true;
    points.set(e.pointerId, next);
    const delta = projectionRef.current.unproject(dx, dy);
    const other = [...points.values()].find(point => point !== next);
    if (!other) {
      moveCamera(curr => ({ ...curr, x: curr.x + delta.x, y: curr.y + delta.y }));
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const { x: cx, y: cy } = projectionRef.current.screenPoint(
      (prev.x + other.x) / 2 - rect.left, (prev.y + other.y) / 2 - rect.top, stageSize,
    );
    const distance = (p: typeof next) => Math.max(12, Math.hypot(p.x - other.x, p.y - other.y));
    const ratio = distance(next) / distance(prev);
    moveCamera(curr => {
      const zoom = Math.max(MIN_CAMERA_ZOOM, Math.min(MAX_CAMERA_ZOOM, curr.zoom * ratio));
      return {
        zoom,
        x: cx + delta.x / 2 - (cx - curr.x) * zoom / curr.zoom,
        y: cy + delta.y / 2 - (cy - curr.y) * zoom / curr.zoom,
      };
    });
  }, [moveCamera, view, stageSize]);

  // Mouse and pen keep the existing empty-background drag behavior.
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    camX: number;
    camY: number;
    moved: boolean;
    cleanup?: () => void;
  } | null>(null);

  useEffect(() => () => {
    dragRef.current?.cleanup?.();
  }, []);

  const handlePointerDown = useCallback((e: ReactPointerEvent<SVGSVGElement>) => {
    // The painter reuses its slots when focus changes. Remember the name
    // under the pointer before blur or SVG pointer capture changes the target.
    pressedName.current = (e.target as Element).closest<SVGGElement>('[data-g09-label]')?.dataset.g09Label;
    if (e.pointerType === 'touch') {
      if (touches.current.size >= 2) return;
      suppressTap.current = touches.current.size > 0;
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      return;
    }
    suppressTap.current = false;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as Element | null)?.closest?.('[data-spatial-hit]')) return;
    dragRef.current?.cleanup?.();
    const orbit = relief && e.shiftKey;
    const startPose = poseRef.current;
    const svgEl = e.currentTarget;
    try {
      svgEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer events without an active OS pointer
    }
    const dragState: NonNullable<typeof dragRef.current> = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      camX: cameraRef.current.x,
      camY: cameraRef.current.y,
      moved: false,
    };
    const onWinMove = (ev: PointerEvent) => {
      if (ev.pointerId !== dragState.pointerId) return;
      const dx = ev.clientX - dragState.startX;
      const dy = ev.clientY - dragState.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragState.moved = true;
      if (dragState.moved && cameraRef.current.zoom < FAR_ZOOM) suppressTap.current = true;
      if (orbit) {
        const turn = Math.max(-32, Math.min(32, Math.round(startPose.yaw + dx / 4)));
        const pitch = Math.max(5, Math.min(35, Math.round(startPose.tilt - dy / 4)));
        rotate(turn, pitch);
        return;
      }
      const delta = projectionRef.current.unproject(dx, dy);
      moveCamera(curr => ({ ...curr, x: dragState.camX + delta.x, y: dragState.camY + delta.y }));
    };
    const endDrag = (ev: PointerEvent) => {
      if (ev.pointerId !== dragState.pointerId) return;
      if (svgEl.hasPointerCapture(dragState.pointerId)) {
        try {
          svgEl.releasePointerCapture(dragState.pointerId);
        } catch {
          // Ignore if already released
        }
      }
      commitGesture();
      dragState.cleanup?.();
      if (dragRef.current === dragState) dragRef.current = null;
    };
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    dragState.cleanup = () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
    };
    dragRef.current = dragState;
  }, [moveCamera, commitGesture, view, relief, rotate]);

  // Mouse/pen already listen on window (including capture loss). Listening
  // to the same movement on the SVG as well doubled work on every drag.
  const handlePointerUp = useCallback((e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'touch') {
      touches.current.delete(e.pointerId);
      if (!touches.current.size) commitGesture();
      return;
    }
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }
    }
    commitGesture();
    d.cleanup?.();
    dragRef.current = null;
  }, [commitGesture]);

  const zoomAtPoint = useCallback((factor: number, clientX?: number, clientY?: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    const { x: px, y: py } = projectionRef.current.screenPoint(
      clientX !== undefined && rect ? clientX - rect.left : stageSize.width / 2,
      clientY !== undefined && rect ? clientY - rect.top : stageSize.height / 2, stageSize,
    );
    moveCamera(curr => {
      const nextZoom = Math.max(MIN_CAMERA_ZOOM, Math.min(MAX_CAMERA_ZOOM, curr.zoom * factor));
      const scale = nextZoom / curr.zoom;
      return {
        zoom: nextZoom,
        x: px - (px - curr.x) * scale,
        y: py - (py - curr.y) * scale,
      };
    });
  }, [stageSize, moveCamera, view]);

  useEffect(() => {
    const svg = stageRef.current?.querySelector('svg.g09-svg');
    if (!(svg instanceof SVGSVGElement)) return;
    const handleWheel = (event: WheelEvent) => {
      if (!event.deltaY || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stageSize.height : 1;
      const delta = Math.max(-120, Math.min(120, event.deltaY * units));
      zoomAtPoint(Math.exp(-delta * 0.0014), event.clientX, event.clientY);
    };
    svg.addEventListener('wheel', handleWheel, { passive: false });
    return () => svg.removeEventListener('wheel', handleWheel);
  }, [zoomAtPoint, stageSize.height]);

  // Keep the focus point in world units. Panning, zooming and history
  // restoration can all change the nearest card without selecting a person.
  const stops = useMemo(() => sceneStops(sceneData, tribesScene, abrahamScene, branchScene),
    [sceneData, tribesScene, abrahamScene, branchScene]);
  const cx = stageSize.width / 2;
  const cy = stageSize.height / 2;
  const distance = (item: typeof stops[number]) =>
    Math.hypot(camera.x + item.cx * camera.zoom - cx, camera.y + item.cy * camera.zoom - cy);
  const nearest = stops.reduce((best, item, i) => distance(item) < distance(stops[best]) ? i : best, 0);
  const centered = stops.length > 0 && distance(stops[nearest]) < 1 ? nearest : -1;
  const centeredId = stops[centered]?.person.id;
  useLayoutEffect(() => {
    const layer = namesLayer.current;
    if (!layer) return;
    // The central medallion already carries its own name. Keep the branch
    // selectors, fan links and medallion clear at every camera angle.
    const center = tribesScene?.jacobCenter;
    const reserved = center
      ? [{ x: center.cx - center.r, y: center.cy - center.r, w: 2 * center.r, h: 2 * center.r }]
      : sceneLevel === 'l0' ? sceneData.clusters.flatMap(cluster =>
        stageMode === 'desktop' ? [cluster, ...layoutClusterFanItems(cluster)] : [cluster]) : [];
    names.current = starPainter(layer, center ? stops.slice(1) : stops, reserved, stageSize);
    highlighted.current = undefined;
    return () => { layer.replaceChildren(); names.current = null; };
  }, [stops, stageSize, sceneData, sceneLevel, stageMode, tribesScene]);
  useLayoutEffect(() => {
    if (camera.zoom < FAR_ZOOM) names.current?.paint(view, camera, highlighted.current ?? centeredId);
    else highlighted.current = undefined;
  }, [camera, view, centeredId, stops, stageSize]);
  const highlightName = (target: EventTarget | null) => {
    if (cameraRef.current.zoom >= FAR_ZOOM) return;
    const id = target instanceof Element ? target.closest<SVGGElement>('[data-g09-stop]')?.dataset.g09Stop : undefined;
    if (highlighted.current === id) return;
    highlighted.current = id;
    names.current?.paint(projectionRef.current, cameraRef.current, id ?? centeredId);
  };
  const focusAfterExtent = useRef<string | undefined>(undefined);
  const pendingFlight = useRef<SpatialCamera | null>(null);
  const visitStop = useCallback((index: number) => {
    const item = stops[index];
    if (!item) return;
    const zoom = Math.max(MIN_CAMERA_ZOOM, Math.min(
      Math.max(camera.zoom, 1.12), (stageSize.width - 24) / item.w, (stageSize.height - 24) / item.h,
    ));
    const next = { zoom, x: cx - item.cx * zoom, y: cy - item.cy * zoom };
    if (isLandscapeStage) {
      setRightOpen(false);
      stageRef.current?.querySelector<SVGSVGElement>('.g09-svg')?.focus({ preventScroll: true });
    }
    pendingFlight.current = cameraRef.current;
    setCamera(next);
  }, [stops, camera.zoom, stageSize, cx, cy, isLandscapeStage]);
  const toggleFamilyExtent = () => {
    if (nav.level !== 'l1' || nav.clusterId !== 'abraham-descendants') return;
    if (stageMode !== 'desktop') { setLeftOpen(false); setRightOpen(false); }
    skipNextAutoFitRef.current = false;
    focusAfterExtent.current = centeredId;
    setNav(curr => ({
      ...pushClusterNav(curr, 'abraham-descendants', cameraRef.current),
      extent: curr.extent ? undefined : 'full',
    }));
  };

  // Keep the selected person's place when both diagrams contain them.
  // For a relative outside the other view the normal fit remains in force.
  useEffect(() => {
    const id = focusAfterExtent.current;
    focusAfterExtent.current = undefined;
    if (id) visitStop(stops.findIndex(item => item.person.id === id));
  }, [nav.extent, stops]);

  // Only deliberate steps glide. The real camera and history commit once,
  // and a drag, resize or Back immediately supersedes the visual transition.
  useLayoutEffect(() => {
    const previous = pendingFlight.current;
    pendingFlight.current = null;
    const group = stageRef.current?.querySelector<SVGGElement>('.g09-scene-camera');
    if (!previous || !group?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const frame = (c: SpatialCamera) => ({ transform: view.transform(c, stageSize, true) });
    const anim = group.animate([frame(previous), frame(camera)], { duration: 280, easing: 'ease-out' });
    return () => anim.cancel();
  }, [camera, sceneLevel, stageSize, hasActiveDrawer, view]);

  const stepper = stops.length > 1 && !tourActive && (
    <div className="g09-stepper" data-g09-stepper role="group" aria-label="Переход по карточкам схемы">
      <button type="button" aria-label="Предыдущая карточка" disabled={nearest === 0}
        onClick={() => visitStop(nearest - 1)}>‹</button>
      <label>
        <span aria-hidden="true">{centered < 0 ? (sceneLevel === 'l0' ? 'К имени на древе' : 'К имени на ветви')
          : stops[centered].person.name.ru}</span>
        <small aria-hidden="true">{centered < 0 ? '' : (centered + 1) + ' / ' + stops.length} ⌄</small>
        <select aria-label="Перейти к человеку на схеме" value={centered < 0 ? '' : stops[centered].person.id}
          onChange={event => visitStop(stops.findIndex(item => item.person.id === event.currentTarget.value))}>
          <option value="" disabled>Выберите имя</option>
          {stops.map(({ person }, index) => (
            <option key={person.id} value={person.id}>
              {index + 1}. {person.name.ru}{person.ref ? ' · ' + person.ref.split(';')[0] : ''}
            </option>
          ))}
        </select>
      </label>
      <button type="button" aria-label="Следующая карточка" disabled={nearest === stops.length - 1}
        onClick={() => visitStop(nearest + 1)}>›</button>
    </div>
  );

  // SVG may be letterboxed inside the rail. Invert its screen matrix
  // before applying the miniature's world scale, including during a drag.
  const miniDrag = useRef<{
    id: number; x: number; y: number; dx: number; dy: number; moved: boolean;
  } | null>(null);
  const miniPoint = (event: ReactPointerEvent<SVGSVGElement>) => {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return {
      x: (point.x - minimapTransform.ox) / minimapTransform.s,
      y: (point.y - minimapTransform.oy) / minimapTransform.s,
    };
  };
  const centerMap = (x: number, y: number) => {
    const wx = Math.max(sceneBounds.minX, Math.min(sceneBounds.maxX, x));
    const wy = Math.max(sceneBounds.minY, Math.min(sceneBounds.maxY, y));
    setCamera(curr => ({ ...curr, x: cx - wx * curr.zoom, y: cy - wy * curr.zoom }));
  };
  const startMiniDrag = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const point = miniPoint(event);
    if (!point) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const dx = (cx - camera.x) / camera.zoom - point.x;
    const dy = (cy - camera.y) / camera.zoom - point.y;
    const projected = view.project(dx * camera.zoom, dy * camera.zoom);
    const inside = Math.abs(projected.x) <= cx && Math.abs(projected.y) <= cy;
    miniDrag.current = { id: event.pointerId, x: event.clientX, y: event.clientY,
      dx: inside ? dx : 0, dy: inside ? dy : 0, moved: false };
  };
  const moveMiniDrag = (event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = miniDrag.current;
    if (!drag || drag.id !== event.pointerId) return;
    const point = miniPoint(event);
    if (!point) return;
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= 3) drag.moved = true;
    if (drag.moved) centerMap(point.x + drag.dx, point.y + drag.dy);
    else if (event.type === 'pointerup') centerMap(point.x, point.y);
  };
  const stopMiniDrag = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (miniDrag.current?.id === event.pointerId) miniDrag.current = null;
  };

  const autoMatch = useMemo(() => automaticGenealogySearchResult(searchResults, query), [searchResults, query]);

  const handleSpatialKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== 'Escape' || hasActiveDrawer) return;
      if (stageMode !== 'desktop' && (leftOpen || rightOpen)) {
        e.preventDefault();
        if (rightOpen) {
          setRightOpen(false);
          stageRef.current?.closest('.g09-spatial')?.querySelector<HTMLElement>('[data-g09-nav-toggle]')?.focus({ preventScroll: true });
        } else if (leftOpen) {
          setLeftOpen(false);
          stageRef.current?.closest('.g09-spatial')?.querySelector<HTMLElement>('[data-g09-era-toggle]')?.focus({ preventScroll: true });
        }
      }
    },
    [hasActiveDrawer, stageMode, leftOpen, rightOpen],
  );

  const handleSvgKeyDown = useCallback(
    (e: React.KeyboardEvent<SVGSVGElement>) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.target !== e.currentTarget) {
        const node = (e.target as Element).closest<SVGGElement>('[data-g09-stop]');
        if (!node || !e.key.startsWith('Arrow')) return;
        e.preventDefault();
        const index = relativeStop(stops, relations, node.dataset.g09Stop!, e.key);
        if (index < 0) return;
        visitStop(index);
        const id = CSS.escape(stops[index].person.id);
        e.currentTarget.querySelector<SVGGElement>(`[data-g09-stop="${id}"]`)?.focus({ preventScroll: true });
        return;
      }
      const panStep = 72;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCamera(curr => ({ ...curr, x: curr.x + panStep }));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCamera(curr => ({ ...curr, x: curr.x - panStep }));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setCamera(curr => ({ ...curr, y: curr.y + panStep }));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setCamera(curr => ({ ...curr, y: curr.y - panStep }));
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomAtPoint(1.18);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        zoomAtPoint(0.84);
      } else if (e.key === '0') {
        e.preventDefault();
        fitCurrentScene();
      }
    },
    [zoomAtPoint, fitCurrentScene, stops, relations, visitStop],
  );

  const showEmptyFilterNotice = Boolean(
    sceneLevel === 'l1' &&
      activeCluster &&
      (activeCluster.admittedCount === 0 || (branchScene && branchScene.cards.length === 0)),
  );

  const switchProjection = (next: boolean) => {
    if (next === relief) return;
    commitGesture();
    setPose({ ...poseRef.current, relief: next });
  };
  const projectionControls = (
    <div role="group" aria-label="Вид древа" className="g09-view">
      <button type="button" aria-pressed={!relief} data-g09-plane="2d" onClick={() => switchProjection(false)}>2D</button>
      <button type="button" aria-pressed={relief} data-g09-plane="3d" onClick={() => switchProjection(true)}>3D</button>
    </div>
  );
  const angles = relief && (
    <fieldset className="g09-angles">
      <legend>Ракурс</legend>
      <label>Поворот
        <input type="range" min="-32" max="32" ref={yawInput} defaultValue={yaw} aria-valuetext={`${yaw}°`}
          onInput={event => rotate(event.currentTarget.valueAsNumber, poseRef.current.tilt)}
          onPointerUp={commitGesture} onBlur={commitGesture} onKeyUp={commitGesture} />
        <output>{yaw}°</output>
      </label>
      <label>Наклон
        <input type="range" min="5" max="35" ref={tiltInput} defaultValue={tilt} aria-valuetext={`${tilt}°`}
          onInput={event => rotate(poseRef.current.yaw, event.currentTarget.valueAsNumber)}
          onPointerUp={commitGesture} onBlur={commitGesture} onKeyUp={commitGesture} />
        <output>{tilt}°</output>
      </label>
      <button type="button" className="g09-btn" onClick={() => { commitGesture(); setPose(readAtlasView(null, false)); }}>Исходный ракурс</button>
      {stageMode === 'desktop' && <small>Для поворота удерживайте Shift и тяните за фон.</small>}
    </fieldset>
  );
  const zoomPercent = Math.round(camera.zoom * 100);
  const currentTitle =
    sceneLevel === 'l0'
      ? 'От Адама до Иисуса Христа'
      : activeCluster
        ? activeCluster.label
        : 'Библейский атлас родословий';
  const currentSubtitle =
    sceneLevel === 'l0'
      ? 'Как читать древо ↓'
      : activeCluster
        ? `${activeCluster.subtitle} · В атласе — ${activeCluster.admittedCount}`
        : '';

  return (
    <div
      className="g09-spatial"
      data-g09-spatial
      data-g09-projection={relief ? '3d' : '2d'}
      data-g09-level={nav.level}
      data-g09-scene-level={sceneLevel}
      data-g09-stage-mode={stageMode}
      data-g09-cluster={nav.clusterId ?? undefined}
      onKeyDown={handleSpatialKeyDown}
    >
      {/* ── Top Editorial Header ── */}
      <header ref={topbarRef} className="g09-topbar" aria-label="Навигация пространственного атласа">
        <a className="g09-topbar__brand" href="#genealogy-guide" aria-label="Руководство по родословию">
          <div className="g09-topbar__medallion" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M12 21v-6.4" />
              <path d="M9.2 15c-2.3 0-4-1.6-4-3.7 0-1.4.8-2.6 2-3.2-.1-.3-.1-.5-.1-.8 0-1.9 1.5-3.4 3.4-3.4 1.2 0 2.3.6 2.9 1.6.5-.3 1.1-.5 1.7-.5 1.9 0 3.4 1.5 3.4 3.4 0 .3 0 .5-.1.8 1.1.5 1.9 1.7 1.9 3.1 0 2.1-1.7 3.7-4 3.7z" />
            </svg>
          </div>
          <div className="g09-topbar__titles">
            <strong>{currentTitle}</strong>
            <span>{currentSubtitle}</span>
          </div>
        </a>

        <nav className="g09-topbar__breadcrumbs" aria-label="Уровень атласа">
          {nav.history.length > 0 && (
            <button
              type="button"
              className="g09-btn g09-btn--accent"
              onClick={handleBack}
              data-g09-back
            >
              ← Назад
            </button>
          )}
          <span className="g09-level-badge" data-g09-level-badge>
            {nav.level === 'l0' ? 'Обзор древа' : nav.level === 'l1' ? 'Семейная ветвь' : 'О человеке'}
          </span>
        </nav>

        <div className="g09-topbar__actions">
          {sceneLevel === 'l0' && (
            <button type="button" className="g09-btn" onClick={handleJumpToJesus} data-g09-jump-jesus>
              {isLandscapeStage ? 'К Христу' : 'К Христу →'}
            </button>
          )}
          {nav.level === 'l1' && activeCluster?.id === 'abraham-descendants' && (
            <button type="button" className="g09-btn" data-g09-family-extent onClick={toggleFamilyExtent}>
              {nav.extent ? 'К семье' : `Ветвь · ${activeCluster.admittedCount}`}
            </button>
          )}
          <button type="button" className="g09-btn" onClick={() => setLeftOpen(v => !v)} aria-expanded={leftOpen} data-g09-era-toggle>
            Эпохи
          </button>
          <button type="button" className="g09-btn" onClick={() => setRightOpen(v => !v)} aria-expanded={rightOpen} data-g09-nav-toggle>
            {isLandscapeStage ? 'Поиск' : 'Навигатор'}
          </button>
          <button type="button" className="g09-btn" onClick={onOpenSplit}>
            Мф / Лк
          </button>
          <button
            type="button"
            className={`g09-btn ${tourActive ? 'is-active' : ''}`}
            aria-pressed={tourActive}
            data-g09-tour
            onClick={onStartTour}
          >
            Тур
          </button>
          <button type="button" className="g09-btn" onClick={() => { saveView(); onExitSpatial(); }} data-g09-exit-spatial>
            {isLandscapeStage || isCompactStage ? 'Граф' : 'Классический граф'}
          </button>
        </div>
      </header>

      {/* ── Main 3-Column Spatial Workspace ── */}
      <div ref={workspaceRef} className="g09-workspace">
        {/* Left Era Rail (REF04) */}
        {leftOpen && (
          <aside className="g09-left-rail" aria-label="Эпохи Писания">
            <div className="g09-rail-header">
              <span>Эпохи Писания</span>
              <button
                type="button"
                className="g09-icon-btn"
                onClick={() => setLeftOpen(false)}
                aria-label="Свернуть панель эпох"
              >
                «
              </button>
            </div>
            <ol className="g09-era-list">
              {SPATIAL_ERAS.map(era => {
                const isActive =
                  selected?.era !== undefined && era.eraIds.includes(selected.era);
                return (
                  <li key={era.id}>
                    <button
                      type="button"
                      className={`g09-era-btn${isActive ? ' is-active' : ''}`}
                      onClick={() => handleSelectEra(era.anchorId)}
                      data-g09-era={era.id}
                    >
                      <span className="g09-era-btn__roman">{era.roman}</span>
                      <span className="g09-era-btn__text">
                        <strong>{era.label}</strong>
                        <small>{era.books}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <div className="g09-rail-footer">
              <a href="#genealogy-methodology">Методология и статусы связей</a>
            </div>
          </aside>
        )}

        {/* Center SVG Spatial Stage */}
        <div className="g09-stage" data-g09-stage>
          <div ref={stageRef} className="g09-svg-wrap">
          <svg
            className="g09-svg"
            viewBox={`0 0 ${stageSize.width} ${stageSize.height}`}
            role="group"
            tabIndex={0}
            aria-roledescription="интерактивный атлас"
            aria-label={currentTitle}
            data-g09-detail={camera.zoom < FAR_ZOOM ? 'stars' : 'cards'}
            data-g09-camera-x={Math.round(camera.x)}
            data-g09-camera-y={Math.round(camera.y)}
            data-g09-camera-zoom={camera.zoom.toFixed(3)}
            onPointerDown={handlePointerDown}
            onFocus={e => highlightName(e.target)}
            onBlur={() => highlightName(null)}
            onPointerOver={e => {
              if (e.pointerType === 'mouse' && !(e.target as Element).closest('[data-g09-label]')) highlightName(e.target);
            }}
            onPointerLeave={() => highlightName(null)}
            onPointerMove={e => { if (e.pointerType === 'touch') moveTouch(e); }}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onClickCapture={e => {
              const label = pressedName.current;
              pressedName.current = undefined;
              if (suppressTap.current && e.detail > 0) {
                e.preventDefault();
                e.stopPropagation();
                return;
              }
              if (cameraRef.current.zoom >= FAR_ZOOM || !e.detail) return;
              const node = label
                ? e.currentTarget.querySelector<SVGGElement>(`[data-g09-stop="${CSS.escape(label)}"]`)
                : (e.target as Element).closest<SVGGElement>('[data-g09-stop]');
              if (!node || !node.querySelector('.g09-star')) return;
              const index = stops.findIndex(item => item.person.id === node.dataset.g09Stop);
              if (index < 0) return;
              e.stopPropagation();
              visitStop(index);
              node.focus({ preventScroll: true });
            }}
            onKeyDown={handleSvgKeyDown}
          >
            <defs>
              <radialGradient id="g09-paper-grad" cx="50%" cy="22%" r="78%">
                <stop offset="0%" stopColor={palette.paper0} />
                <stop offset="62%" stopColor={palette.paper1} />
                <stop offset="100%" stopColor={palette.paperEdge} />
              </radialGradient>
              <linearGradient id="g09-gold-grad" gradientUnits="userSpaceOnUse"
                x1="0" y1="0" x2={isLandscapeStage ? 240 : 0} y2={isLandscapeStage ? 0 : 240}
                spreadMethod="reflect">
                <stop offset="0%" stopColor={palette.goldHi} />
                <stop offset="50%" stopColor={palette.gold} />
                <stop offset="100%" stopColor={palette.goldLo} />
              </linearGradient>
              <linearGradient id="g09-bronze" x1="0" x2="1" y1="0" y2="0">
                <stop stopColor={palette.goldLo} />
                <stop offset=".18" stopColor={dark ? '#463c26' : '#896b3b'} />
                <stop offset=".54" stopColor={dark ? '#967842' : '#cda976'} />
                <stop offset=".84" stopColor={dark ? '#504932' : '#88633d'} />
                <stop offset="1" stopColor={palette.goldLo} />
              </linearGradient>
              <radialGradient id="g09-halo">
                <stop offset="0" stopColor={palette.goldHi} />
                <stop offset="1" stopColor={palette.gold} stopOpacity="0" />
              </radialGradient>
              <radialGradient id="g09-pearl" cx="30%" cy="20%" r="80%">
                <stop stopColor="#fffef3" />
                <stop offset=".76" stopColor={palette.goldHi} />
                <stop offset="1" stopColor={palette.goldLo} />
              </radialGradient>
              <linearGradient id="g09-card-grad" x1="0" y1="0" x2=".28" y2="1">
                <stop offset="0%" stopColor={dark ? '#395357' : '#fffef9'} />
                <stop offset="9%" stopColor={palette.cardTop} />
                <stop offset="100%" stopColor={palette.cardBot} />
              </linearGradient>
              <linearGradient id="g09-mega-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={palette.megaTop} />
                <stop offset="100%" stopColor={palette.megaBot} />
              </linearGradient>
              <radialGradient id="g09-christ-bloom" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={palette.goldGlow} stopOpacity="0.58" />
                <stop offset="40%" stopColor={palette.goldHi} stopOpacity="0.24" />
                <stop offset="100%" stopColor={palette.goldHi} stopOpacity="0" />
              </radialGradient>
              <linearGradient id="g09-christ-ray" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={palette.goldHi} stopOpacity="0.82" />
                <stop offset="100%" stopColor={palette.goldGlow} stopOpacity="0" />
              </linearGradient>
              <marker id="g09-order" markerWidth="8" markerHeight="10" refX="4" refY="5" orient="auto" markerUnits="userSpaceOnUse">
                <path d="M 1 1 L 7 5 L 1 9" fill="none" stroke={palette.ink} strokeWidth="1.6" />
              </marker>
              <filter id="g09-card-shadow" x="-25%" y="-25%" width="150%" height="165%">
                <feDropShadow dx="0" dy="4" stdDeviation="4.25" floodColor={dark ? '#000000' : '#4a3616'} floodOpacity={dark ? '0.3' : '0.12'} />
              </filter>
            </defs>

            <rect x="0" y="0" width={stageSize.width} height={stageSize.height} fill="url(#g09-paper-grad)" />

            <g
              ref={sceneGroup}
              className="g09-scene-camera"
              style={{ '--g09-print-camera': `translate(${printX}px, ${printY}px) scale(${printScale})` } as CSSProperties}
              transform={view.transform(camera, stageSize)}
            >
              {/* ── LEVEL 0: REF04 PANORAMIC ATLAS (kept mounted on L0 -> L2 person inspection) ── */}
              {sceneLevel === 'l0' && (
                <g data-g09-scene="l0">
                  {/* Editorial Stage Hero + Clean Era Dividers (Desktop) */}
                  {stageMode === 'desktop' && (
                    <g aria-hidden="true" pointerEvents="none">
                      <EditorialCrownCrest cx={0} y={-106} color={palette.gold} hiColor={palette.goldHi} />
                      <text
                        x="0"
                        y="-74"
                        textAnchor="middle"
                        fill={palette.ink}
                        fontSize="26"
                        fontWeight="700"
                        letterSpacing="0.4"
                      >
                        От Адама до Иисуса Христа
                      </text>
                      <text
                        x="0"
                        y="-52"
                        textAnchor="middle"
                        fill={palette.goldLo}
                        fontSize="12.2"
                        fontStyle="italic"
                      >
                        Выберите имя или откройте ветвь семьи
                      </text>
                      <EditorialOrnament cx={0} y={-35} span={190} color={palette.gold} />

                      {SPATIAL_L0_ERA_BANDS.map(band => (
                        <g key={band.id} opacity={dark ? 0.45 : 0.6}>
                          <line
                            x1="-584"
                            y1={band.y}
                            x2="-14"
                            y2={band.y}
                            stroke={palette.megaBorder}
                            strokeWidth="1"
                            strokeDasharray="4 6"
                          />
                          <line
                            x1="14"
                            y1={band.y}
                            x2="584"
                            y2={band.y}
                            stroke={palette.megaBorder}
                            strokeWidth="1"
                            strokeDasharray="4 6"
                          />
                          <text
                            x="-158"
                            y={band.y - 6}
                            textAnchor="middle"
                            fill={palette.inkFaint}
                            fontSize="8.8"
                            fontWeight="700"
                            letterSpacing="0.8"
                          >
                            {band.label}
                          </text>
                        </g>
                      ))}
                    </g>
                  )}

                  {/* Decorative Messianic Aureole behind all interactive elements (pointer-transparent) */}
                  {sceneData.anchors
                    .filter(a => a.messiah)
                    .map(anchor => (
                      <ChristAureole
                        key={`aureole-${anchor.id}`}
                        cx={anchor.x + anchor.w / 2}
                        cy={anchor.y + anchor.h / 2}
                        radius={isCompactStage || isLandscapeStage ? 76 : 118}
                        palette={palette}
                        dark={dark}
                      />
                    ))}

                  {/* Luminous Spine Halo (Desktop) */}
                  {stageMode === 'desktop' && showGolden && (
                    <line
                      x1="0"
                      y1="30"
                      x2="0"
                      y2="1150"
                      stroke={palette.goldGlow}
                      strokeWidth="12"
                      strokeLinecap="round"
                      opacity={dark ? 0.12 : 0.24}
                      pointerEvents="none"
                    />
                  )}

                  {/* Non-legal Messianic Spine Segments (direct / multi-gen) */}
                  <g opacity={showGolden ? 1 : 0.35}>
                    {sceneData.segments
                      .filter(seg => seg.kind !== 'legal-final')
                      .map(seg => {
                        const from = sceneData.anchors.find(a => a.id === seg.fromId);
                        const to = sceneData.anchors.find(a => a.id === seg.toId);
                        if (!from || !to) return null;
                        const isMultiGen = seg.kind === 'multi-gen';
                        const spineX = isCompactStage ? from.x + 25 : 0;
                        const x1 = isLandscapeStage ? from.x + from.w : spineX;
                        const y1 = isLandscapeStage ? from.y + from.h / 2 : from.y + from.h;
                        const x2 = isLandscapeStage ? to.x : spineX;
                        const y2 = isLandscapeStage ? to.y + to.h / 2 : to.y;
                        const midX = (x1 + x2) / 2;
                        const midY = (y1 + y2) / 2;
                        const labelX = isLandscapeStage ? midX : isCompactStage ? -34 : 0;
                        const labelY = isCompactStage ? to.y - 33 : midY;
                        const gapWidth = isLandscapeStage ? 80 : 164;
                        const gapHeight = isCompactStage || isLandscapeStage ? 56 : 44;
                        const showGenerations = (opener: SVGGElement) => {
                          if (from.person && to.person) {
                            handleOpenPerson(from.person, `[data-g09-gap="${from.id}"]`, opener, to.id);
                          }
                        };

                        return (
                          <g
                            key={`seg-${seg.fromId}-${seg.toId}`}
                            data-g09-spine-segment={`${seg.fromId}-${seg.toId}`}
                            data-g09-spine-kind={seg.kind}
                          >
                            <line
                              x1={x1}
                              y1={y1}
                              x2={x2}
                              y2={y2}
                              stroke="url(#g09-gold-grad)"
                              strokeWidth={isCompactStage ? '3' : isMultiGen ? '4.2' : '5.5'}
                              strokeDasharray={isMultiGen ? '7 5' : undefined}
                              strokeLinecap="round"
                            />
                            {!isCompactStage && (
                              <circle
                                cx={midX}
                                cy={midY}
                                r={isMultiGen ? '3.8' : '4.5'}
                                fill={palette.goldHi}
                                stroke={palette.goldLo}
                                strokeWidth="1.4"
                              />
                            )}
                            {isMultiGen && seg.note && from.person && to.person && (
                              <g
                                transform={`translate(${labelX}, ${labelY})`}
                                className="g09-node g09-node--interactive"
                                data-g09-gap={from.id}
                                data-spatial-hit="true"
                                role="button"
                                tabIndex={0}
                                aria-label={`${from.label} → ${to.label}. Показать ${seg.note}`}
                                onClick={event => showGenerations(event.currentTarget)}
                                onKeyDown={event => {
                                  if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault();
                                    showGenerations(event.currentTarget);
                                  }
                                }}
                              >
                                <rect
                                  x={-gapWidth / 2}
                                  y={-gapHeight / 2}
                                  width={gapWidth}
                                  height={gapHeight}
                                  rx={gapHeight / 2}
                                  fill={palette.cardTop}
                                  stroke={palette.gold}
                                  strokeWidth="1.5"
                                />
                                <text x="0" y={isLandscapeStage ? -2 : 5} textAnchor="middle"
                                  fill={palette.ink} fontSize={isCompactStage ? 14 : 16} fontWeight="600">
                                  {isLandscapeStage ? (
                                    <><tspan x="0">{seg.note.split(' ')[0]}</tspan>
                                      <tspan x="0" dy="17" fontSize="12">имён ›</tspan></>
                                  ) : `${seg.note}  ›`}
                                </text>
                              </g>
                            )}
                          </g>
                        );
                      })}
                  </g>

                  {/* Connectors + Admitted Person Leaves (REF04) */}
                  {sceneData.clusters.map(cluster => {
                    const anchor = sceneData.anchors.find(a => a.id === cluster.anchorId);
                    if (!anchor) return null;
                    const color = toneColor(cluster.tone, palette);
                    const empty = cluster.admittedCount === 0;
                    const dimmed = focusIds
                      ? !cluster.members.some(m => focusIds.has(m.id))
                      : false;
                    const endY = isLandscapeStage ? cluster.y : cluster.y + cluster.h / 2;
                    const startX = isLandscapeStage
                      ? anchor.x + anchor.w / 2
                      : isCompactStage
                        ? anchor.x + 25
                        : cluster.side === 'left'
                          ? anchor.x
                          : anchor.x + anchor.w;
                    const startY = isLandscapeStage
                      ? anchor.y + anchor.h
                      : isCompactStage
                        ? endY
                        : anchor.y + anchor.h / 2;
                    const endX = isLandscapeStage
                      ? cluster.x + cluster.w / 2
                      : isCompactStage
                        ? cluster.x
                        : cluster.side === 'left'
                          ? cluster.x + cluster.w
                          : cluster.x;
                    const midX = (startX + endX) / 2;
                    const fanItems =
                      stageMode === 'desktop' ? layoutClusterFanItems(cluster) : [];
                    const compactLabel = isCompactStage || isLandscapeStage;
                      // Wrap the longest title without shrinking every branch.
                      const wrappedTitle = !compactLabel && cluster.label.length > 18;
                      const labelLeft = cluster.x + (compactLabel ? 46 : 54);

                    return (
                      <g key={cluster.id} opacity={dimmed ? 0.25 : 1}>
                        {isCompactStage || isLandscapeStage ? (
                          <line
                            x1={startX}
                            y1={startY}
                            x2={endX}
                            y2={endY}
                            stroke={color}
                            strokeWidth="2"
                            opacity="0.88"
                          />
                        ) : (
                          <path
                            d={`M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`}
                            fill="none"
                            stroke={empty ? palette.inkFaint : color}
                            strokeWidth={empty ? '1.3' : '2'}
                            strokeDasharray={empty ? '5 5' : undefined}
                            opacity={empty ? 0.55 : 0.85}
                          />
                        )}
                        <circle cx={startX} cy={startY} r="3.4" fill={empty ? palette.inkFaint : color} />

                        {/* Decorative Fan Stems (outside [data-spatial-hit] so hit rects stay exact) */}
                        {fanItems.length > 0 && (
                          <g pointerEvents="none" aria-hidden="true">
                            {fanItems.map((item, idx) => (
                              <path
                                key={`stem-${cluster.id}-${idx}`}
                                d={item.stemPath}
                                fill="none"
                                stroke={color}
                                strokeWidth={item.kind === 'more' ? '1.15' : '1.25'}
                                strokeDasharray={item.kind === 'more' ? '3 3' : undefined}
                                opacity={item.kind === 'more' ? 0.55 : 0.68}
                              />
                            ))}
                          </g>
                        )}

                        {/* Cluster Pill Node (placed before fan leaves in DOM order) */}
                        <g
                          className={empty ? 'g09-node g09-node--muted' : 'g09-node g09-node--interactive'}
                          data-spatial-hit={!empty ? 'true' : undefined}
                          data-g09-cluster-node={cluster.id}
                          role={!empty ? 'button' : undefined}
                          tabIndex={!empty ? 0 : undefined}
                          aria-label={
                            empty
                              ? `${cluster.label}: пока нет данных`
                              : `${cluster.label}: раскрыть (${cluster.admittedCount})`
                          }
                          onClick={() => !empty && handleEnterCluster(cluster)}
                          onKeyDown={e => {
                            if (!empty && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              handleEnterCluster(cluster);
                            }
                          }}
                        >
                          <rect
                            x={cluster.x}
                            y={cluster.y}
                            width={cluster.w}
                            height={cluster.h}
                            rx={compactLabel ? 12 : 18}
                            fill="url(#g09-mega-grad)"
                            stroke={empty ? palette.inkFaint : color}
                            strokeWidth={empty ? '1.3' : '1.55'}
                            strokeDasharray={empty ? '6 4' : undefined}
                            filter={empty ? undefined : 'url(#g09-card-shadow)'}
                          />
                          {!empty && isCompactStage && (
                            <path d={`M${cluster.x + cluster.w - 20} ${cluster.y + cluster.h / 2 - 4} l4 4 -4 4`}
                              fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" />
                          )}
                          <circle
                            cx={cluster.x + (compactLabel ? 25 : 30)}
                            cy={cluster.y + cluster.h / 2}
                            r={compactLabel ? '14' : '17'}
                            fill={palette.paper0}
                            stroke={empty ? palette.inkFaint : color}
                            strokeWidth="1.2"
                          />
                          <SpatialIcon
                            id={cluster.icon}
                            x={cluster.x + (compactLabel ? 16 : 20)}
                            y={cluster.y + cluster.h / 2 - (compactLabel ? 9 : 10)}
                            size={compactLabel ? 18 : 20}
                            color={empty ? palette.inkFaint : color}
                          />
                          <text
                            x={labelLeft}
                            y={cluster.y + (compactLabel ? 22 : wrappedTitle ? 18 : 29)}
                            fill={palette.ink}
                            fontSize={isLandscapeStage ? 12 : isCompactStage ? 13.5 : wrappedTitle ? 15.5 : 16.5}
                            fontWeight="700"
                          >
                            {wrappedTitle ? cluster.label.split(' ').map((word, i) => (
                              <tspan key={i} x={labelLeft} dy={i ? 19 : 0}>{word}{' '}</tspan>
                            )) : compactSvgLabel(cluster.label, isLandscapeStage ? 18 : 22)}
                          </text>
                          <text
                            x={labelLeft}
                            y={cluster.y + (compactLabel ? 41 : wrappedTitle ? 58 : 50)}
                            fill={empty ? palette.inkFaint : palette.inkSoft}
                            fontSize={compactLabel ? 11.5 : wrappedTitle ? 13 : 14}
                          >
                            {empty ? 'нет данных' : cluster.l1Kind === 'abraham-family'
                              ? `В ветви · ${cluster.admittedCount}` : `Открыть · ${cluster.admittedCount}`}
                          </text>
                        </g>

                        {/* Real Admitted Person Leaves + Honest +N Remainder (Desktop L0) */}
                        {fanItems.map((item, idx) => {
                          if (item.kind === 'person' && item.person) {
                            const leafPerson = item.person;
                            const leafIcon: SpatialIconId =
                              leafPerson.id === 'reuben' ? 'tribe-reuben'
                              : leafPerson.id === 'simeon' ? 'tribe-simeon'
                              : leafPerson.id === 'solomon' || leafPerson.id === 'hezekiah' ? 'crown'
                              : leafPerson.id === 'moses' || leafPerson.id === 'aaron' ? 'menorah'
                              : leafPerson.id === 'eleazar' || leafPerson.id === 'phinehas' ? 'temple'
                              : leafPerson.id === 'adam' ? 'person'
                              : leafPerson.gender === 'f' ? 'people'
                              : cluster.icon;
                            return (
                              <g
                                key={`fan-${cluster.id}-${leafPerson.id}`}
                                className="g09-node g09-node--interactive"
                                data-spatial-hit="true"
                                data-g09-fan-person={leafPerson.id}
                                role="button"
                                tabIndex={0}
                                aria-label={`${leafPerson.name.ru}: открыть сведения (${cluster.label})`}
                                onClick={e =>
                                  handleOpenPerson(leafPerson, `[data-g09-fan-person="${leafPerson.id}"]`, e.currentTarget)
                                }
                                onKeyDown={e => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleOpenPerson(leafPerson, `[data-g09-fan-person="${leafPerson.id}"]`, e.currentTarget);
                                  }
                                }}
                              >
                                <rect
                                  data-g09-fan-leaf-rect={leafPerson.id}
                                  x={item.x}
                                  y={item.y}
                                  width={item.w}
                                  height={item.h}
                                  rx="12"
                                  fill={palette.cardTop}
                                  stroke={color}
                                  strokeWidth="1.35"
                                />
                                <circle
                                  cx={item.x + 17}
                                  cy={item.y + item.h / 2}
                                  r="10.5"
                                  fill={palette.paper0}
                                  stroke={color}
                                  strokeWidth="1.15"
                                />
                                <SpatialIcon
                                  id={leafIcon}
                                  x={item.x + 10}
                                  y={item.y + item.h / 2 - 7}
                                  size={14}
                                  color={color}
                                />
                                <text
                                  x={item.x + 33}
                                  y={item.y + (leafPerson.ref ? 24 : 32)}
                                  textAnchor="start"
                                  fill={palette.ink}
                                  fontSize="16"
                                  fontWeight="700"
                                >
                                  {compactSvgLabel(leafPerson.name.ru.split(' (')[0], 10)}
                                </text>
                                {leafPerson.ref && (
                                  <text
                                    x={item.x + 33}
                                    y={item.y + 47}
                                    textAnchor="start"
                                    fill={palette.inkSoft}
                                    fontSize="13"
                                  >
                                    {compactSvgLabel(leafPerson.ref.split(';')[0], 12)}
                                  </text>
                                )}
                              </g>
                            );
                          }
                          return (
                            <g
                              key={`fan-more-${cluster.id}-${idx}`}
                              className="g09-node g09-node--interactive"
                              data-spatial-hit="true"
                              data-g09-fan-more={cluster.id}
                              role="button"
                              tabIndex={0}
                              aria-label={`${cluster.label}: ещё ${item.remainingCount} персон`}
                              onClick={() => handleEnterCluster(cluster, `[data-g09-fan-more="${cluster.id}"]`)}
                              onKeyDown={e => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleEnterCluster(cluster, `[data-g09-fan-more="${cluster.id}"]`);
                                }
                              }}
                            >
                              <rect
                                data-g09-fan-more-rect={cluster.id}
                                x={item.x}
                                y={item.y}
                                width={item.w}
                                height={item.h}
                                rx="12"
                                fill={palette.paper0}
                                stroke={color}
                                strokeWidth="1.25"
                                strokeDasharray="4 3"
                              />
                              <text
                                x={item.x + item.w / 2}
                                y={item.y + 35}
                                textAnchor="middle"
                                fill={color}
                                fontSize="13"
                                fontWeight="700"
                              >
                                +{item.remainingCount} · всего {item.totalAdmitted}
                              </text>
                            </g>
                          );
                        })}
                      </g>
                    );
                  })}

                  {/* Spine Anchors (10) */}
                  {sceneData.anchors.map(anchor => {
                    const dimmed = focusIds ? !focusIds.has(anchor.id) : false;
                    const isSelected = activeId === anchor.id;
                    const isJacob = anchor.id === 'jacob';
                    const tribesCluster = sceneData.clusters.find(c => c.id === 'tribes-12');
                    const compactAnchor = isCompactStage || isLandscapeStage;
                      // Allocate a separate baseline to each line. Keep the Hebrew
                      // spelling on the reference line, clear of the subtitle.
                      const [nameY, subtitleY, refY] = anchor.subtitle
                        ? compactAnchor
                          ? (anchor.messiah ? [22, 42, 61] : [19, 38, 55])
                          : [22, 44, 63]
                        : compactAnchor ? [24, 0, 43] : [28, 0, 51];
                      const refSize = compactAnchor ? 11 : anchor.subtitle ? 12.5 : 14;
                    const hebrewName = !compactAnchor && anchor.person?.name.he
                      ? anchor.person.name.he.split(/\s+/)[0]
                      : null;
                    return (
                      <g key={anchor.id} opacity={dimmed ? 0.25 : 1}>
                        <g
                          className="g09-node g09-node--interactive"
                          data-spatial-hit="true"
                          data-g09-anchor={anchor.id}
                          data-g09-stop={anchor.id}
                          aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
                          aria-current={centeredId === anchor.id ? 'location' : undefined}
                          role="button"
                          tabIndex={0}
                          aria-label={`${anchor.label} (${anchor.ref}) — ${isJacob ? 'открыть 12 колен или сведения' : 'открыть сведения'}`}
                          onClick={e => {
                            if (isJacob && tribesCluster) {
                              handleEnterCluster(tribesCluster, '[data-g09-anchor="jacob"]');
                            } else if (anchor.person) {
                              handleOpenPerson(anchor.person, `[data-g09-anchor="${anchor.id}"]`, e.currentTarget);
                            }
                          }}
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              if (isJacob && tribesCluster) handleEnterCluster(tribesCluster, '[data-g09-anchor="jacob"]');
                              else if (anchor.person) handleOpenPerson(anchor.person, `[data-g09-anchor="${anchor.id}"]`, e.currentTarget);
                            }
                          }}
                        >
                          {relief && <PlateSides box={anchor} radius={isCompactStage ? 12 : anchor.h / 2}
                            depth={centeredId === anchor.id ? 15 : 9} />}
                          <StarPoint x={anchor.x} y={anchor.y} w={anchor.w} h={anchor.h} ink={palette.ink} />
                          <rect
                            x={anchor.x}
                            y={anchor.y}
                            width={anchor.w}
                            height={anchor.h}
                            rx={isCompactStage ? 12 : anchor.h / 2}
                            fill="url(#g09-card-grad)"
                            stroke={isSelected ? palette.goldHi : palette.gold}
                            strokeWidth={anchor.messiah || isSelected ? '2.6' : '2'}
                            filter="url(#g09-card-shadow)"
                          />
                          <circle
                            cx={anchor.x + (compactAnchor ? 25 : 30)}
                            cy={anchor.y + anchor.h / 2}
                            r={compactAnchor ? '14' : '17'}
                            fill={palette.paper0}
                            stroke={palette.gold}
                            strokeWidth="1.2"
                          />
                          <SpatialIcon
                            id={anchor.icon}
                            x={anchor.x + (compactAnchor ? 16 : 19)}
                            y={anchor.y + anchor.h / 2 - (compactAnchor ? 9 : 11)}
                            size={compactAnchor ? 18 : 22}
                            color={palette.goldLo}
                          />
                          <text
                            x={anchor.x + (compactAnchor ? 46 : 56)}
                            y={anchor.y + nameY}
                            fill={palette.ink}
                            fontSize={compactAnchor ? (anchor.messiah ? 16 : 15) : 20}
                            fontWeight="700"
                          >
                            {anchor.label}
                          </text>
                          {anchor.subtitle && (
                            <text
                              x={anchor.x + (compactAnchor ? 46 : 56)}
                              y={anchor.y + subtitleY}
                              fill={palette.goldLo}
                              fontSize={compactAnchor ? 12 : 12.5}
                              fontStyle="italic"
                            >
                              {anchor.subtitle}
                            </text>
                          )}
                          <text
                            x={anchor.x + (compactAnchor ? 46 : 56)}
                            y={anchor.y + refY}
                            fill={palette.inkSoft}
                            fontSize={refSize}
                          >
                            {anchor.ref}
                          </text>
                          {hebrewName && (
                            <text
                              x={anchor.x + anchor.w - 16}
                              y={anchor.y + refY}
                              textAnchor="end"
                              fill={palette.goldLo}
                              fontSize={refSize}
                              opacity="0.86"
                            >
                              {hebrewName}
                            </text>
                          )}
                        </g>
                      </g>
                    );
                  })}

                  {/* Legal-final Solomon -> Jesus spine rendered on top of decorative paint for unoccluded hit testing */}
                  {sceneData.segments
                    .filter(seg => seg.kind === 'legal-final')
                    .map(seg => {
                      const from = sceneData.anchors.find(a => a.id === seg.fromId);
                      const to = sceneData.anchors.find(a => a.id === seg.toId);
                      if (!from || !to) return null;
                      const spineX = isCompactStage ? from.x + 25 : 0;
                      const x1 = isLandscapeStage ? from.x + from.w : spineX;
                      const y1 = isLandscapeStage ? from.y + from.h / 2 : from.y + from.h;
                      const x2 = isLandscapeStage ? to.x : spineX;
                      const y2 = isLandscapeStage ? to.y + to.h / 2 : to.y;
                      const labelX = isLandscapeStage ? (x1 + x2) / 2 : isCompactStage ? -34 : 0;
                      const labelY = isCompactStage ? to.y - 33 : (y1 + y2) / 2;
                      const interactiveLegal = Boolean(legalFinalRelation);

                      return (
                        <g
                          key={`seg-${seg.fromId}-${seg.toId}`}
                          opacity={showGolden ? 1 : 0.35}
                          data-g09-spine-segment={`${seg.fromId}-${seg.toId}`}
                          data-g09-spine-kind={seg.kind}
                          data-g09-legal-spine={`${seg.fromId}-${seg.toId}`}
                          className={interactiveLegal ? 'g09-node--interactive' : undefined}
                          data-spatial-hit={interactiveLegal ? 'true' : undefined}
                          role={interactiveLegal ? 'button' : undefined}
                          tabIndex={interactiveLegal ? 0 : undefined}
                          aria-label={
                            interactiveLegal
                              ? 'Юридическая связь Иосиф → Иисус (Мф 1:16): открыть основание'
                              : undefined
                          }
                          onClick={e => {
                            if (interactiveLegal && legalFinalRelation) {
                              e.currentTarget.focus({ preventScroll: true });
                              onInspectRelation(legalFinalRelation);
                            }
                          }}
                          onKeyDown={e => {
                            if (interactiveLegal && legalFinalRelation && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              e.currentTarget.focus({ preventScroll: true });
                              onInspectRelation(legalFinalRelation);
                            }
                          }}
                        >
                          <line
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke={palette.matthew}
                            strokeWidth="3.4"
                            strokeDasharray="5 4"
                            strokeLinecap="round"
                          />
                          {interactiveLegal && (
                            <line
                              x1={x1}
                              y1={y1}
                              x2={x2}
                              y2={y2}
                              stroke="transparent"
                              strokeWidth="32"
                            />
                          )}
                          {seg.note && (
                            <g transform={`translate(${labelX}, ${labelY})`}>
                              <rect
                                x="-76"
                                y="-26"
                                width="152"
                                height="52"
                                rx="16"
                                fill={palette.cardTop}
                                stroke={palette.matthew}
                                strokeWidth="1.4"
                              />
                              <text
                                x="0"
                                y="-4"
                                textAnchor="middle"
                                fill={palette.matthew}
                                fontSize="17"
                                fontWeight="700"
                              >
                                <tspan x="0">… → Иосиф</tspan>
                                <tspan x="0" dy="19" fontSize="13">{seg.note}</tspan>
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })}
                </g>
              )}

              {/* ── LEVEL 1: JACOB / 12 TRIBES RADIAL (REF06) ── */}
              {sceneLevel === 'l1' && tribesScene && (
                <g data-g09-scene="l1-tribes-12">
                  {/* Editorial Header + Top/Bottom Scripture Note Banners (REF06 Desktop / Landscape) */}
                  {tribesScene.landscapeLayout ? (
                    <g aria-hidden="true" pointerEvents="none">
                      <text x="0" y="-22" textAnchor="start" fill={palette.ink} fontSize="18" fontWeight="700">
                        12 Колен Израиля
                      </text>
                      <text x="176" y="-22" textAnchor="start" fill={palette.goldLo} fontSize="11.2" fontStyle="italic">
                        Потомки Иакова (Быт 35:22–26) · 12 сыновей → священство и царство
                      </text>
                    </g>
                  ) : !isCompactStage ? (
                    <g aria-hidden="true" pointerEvents="none">
                      <text x="-52" y="-416" textAnchor="middle" fill={palette.ink} fontSize="24" fontWeight="700">
                        12 Колен Израиля — РАСШИРЕННЫЙ ВИД
                      </text>
                      <text x="-52" y="-392" textAnchor="middle" fill={palette.goldLo} fontSize="12" fontStyle="italic">
                        Потомки Иакова (Израиля) — родоначальники народа завета
                      </text>
                      <rect
                        x="-327"
                        y="-378"
                        width="550"
                        height="26"
                        rx="13"
                        fill={palette.cardTop}
                        stroke={palette.gold}
                        strokeWidth="1"
                        opacity="0.92"
                      />
                      <text x="-52" y="-361" textAnchor="middle" fill={palette.inkSoft} fontSize="10.8">
                        Двенадцать сыновей от Лии, Рахили, Валлы и Зелфы · Бытие 35:22–26
                      </text>

                      {/* Orbital Rings */}
                      <ellipse
                        cx={tribesScene.jacobCenter.cx}
                        cy={tribesScene.jacobCenter.cy}
                        rx={tribesScene.radiusX}
                        ry={tribesScene.radiusY}
                        fill="none"
                        stroke={palette.gold}
                        strokeWidth="1.3"
                        strokeDasharray="4 6"
                        opacity="0.4"
                      />
                      <ellipse
                        cx={tribesScene.jacobCenter.cx}
                        cy={tribesScene.jacobCenter.cy}
                        rx={tribesScene.radiusX * 0.56}
                        ry={tribesScene.radiusY * 0.56}
                        fill="none"
                        stroke={palette.megaBorder}
                        strokeWidth="1"
                        opacity="0.45"
                      />

                      {/* Bottom Joseph Double-Portion Note */}
                      <rect
                        x="-350"
                        y="394"
                        width="596"
                        height="30"
                        rx="12"
                        fill={palette.cardTop}
                        stroke={palette.patriarch}
                        strokeWidth="1"
                        opacity="0.92"
                      />
                      <text x="-52" y="413" textAnchor="middle" fill={palette.inkSoft} fontSize="10.8">
                        Иосиф получил двойную долю через сыновей Ефрема и Манассию · Бытие 48:5–6
                      </text>
                    </g>
                  ) : null}

                  {/* Radial / Orthogonal Spokes from Jacob Medallion */}
                  {tribesScene.sons.map(son => {
                    const edgeColor = son.messianic
                      ? palette.messianic
                      : son.priestly
                        ? palette.priest
                        : palette.patriarch;
                    const fatherRel = relations.find(
                      r => r.kind === 'parent' && r.from === 'jacob' && r.to === son.id,
                    );
                    const jx = tribesScene.jacobCenter.cx;
                    const jy = tribesScene.jacobCenter.cy;
                    const dx = son.cx - jx;
                    const dy = son.cy - jy;
                    const dist = Math.hypot(dx, dy) || 1;
                    const tStart = (tribesScene.jacobCenter.r + 16) / dist;
                    const edgeHalf = Math.min(
                      Math.abs(dx) > 0.01 ? (son.w / 2) / Math.abs(dx) : 1,
                      Math.abs(dy) > 0.01 ? (son.h / 2) / Math.abs(dy) : 1,
                    );
                    const tEnd = Math.max(tStart + 0.08, 1 - edgeHalf);
                    const tMid = (tStart + tEnd) / 2;
                    const midX = jx + dx * tMid;
                    const midY = jy + dy * tMid;
                    const compactStemStartY = jy + tribesScene.jacobCenter.r;
                    const compactTrunkX = son.x < 0 ? -3 : 3;
                    const compactTargetX = son.x < 0 ? son.x + son.w : son.x;
                    const landStartX = jx + tribesScene.jacobCenter.r;
                    const landBusX = 164;
                    return (
                      <g key={`spoke-${son.id}`}>
                        {isCompactStage ? (
                          <path
                            d={`M ${jx} ${compactStemStartY} L ${compactTrunkX} ${compactStemStartY + 12} L ${compactTrunkX} ${son.cy - 10} Q ${compactTrunkX} ${son.cy} ${compactTargetX} ${son.cy}`}
                            fill="none"
                            stroke={edgeColor}
                            strokeWidth={son.messianic || son.priestly ? '2.2' : '1.35'}
                            opacity={son.messianic || son.priestly ? 0.9 : 0.48}
                          />
                        ) : tribesScene.landscapeLayout ? (
                          <path
                            d={`M ${landStartX} ${jy} L ${landBusX} ${jy} L ${landBusX} ${son.cy} L ${son.x} ${son.cy}`}
                            fill="none"
                            stroke={edgeColor}
                            strokeWidth={son.messianic || son.priestly ? '2' : '1.25'}
                            opacity={son.messianic || son.priestly ? 0.88 : 0.44}
                          />
                        ) : (
                          <line
                            x1={jx}
                            y1={jy}
                            x2={son.cx}
                            y2={son.cy}
                            stroke={edgeColor}
                            strokeWidth={son.messianic || son.priestly ? '2.8' : '1.7'}
                            opacity={son.messianic || son.priestly ? 0.92 : 0.62}
                          />
                        )}
                        {fatherRel && !isCompactStage && !tribesScene.landscapeLayout && (
                          <circle
                            cx={midX}
                            cy={midY}
                            r="8.5"
                            fill={palette.cardTop}
                            stroke={edgeColor}
                            strokeWidth="1.5"
                            className="g09-node--interactive"
                            data-spatial-hit="true"
                            data-g09-relation-hit={fatherRel.id}
                            role="button"
                            tabIndex={0}
                            aria-label={`Основание связи: Иаков → ${son.person.name.ru}`}
                            onClick={e => {
                              e.currentTarget.focus({ preventScroll: true });
                              onInspectRelation(fatherRel);
                            }}
                            onKeyDown={e => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.currentTarget.focus({ preventScroll: true });
                                onInspectRelation(fatherRel);
                              }
                            }}
                          >
                            <title>Основание связи: Иаков → {son.person.name.ru}</title>
                          </circle>
                        )}
                      </g>
                    );
                  })}

                  {/* Priestly & Messianic Structured Callouts (REF06 Desktop + Compact Stacked + Landscape) */}
                  {isCompactStage ? (
                    <g>
                      <rect
                        x="-184"
                        y="216"
                        width="368"
                        height="110"
                        rx="12"
                        fill="url(#g09-card-grad)"
                        stroke={palette.priest}
                        strokeWidth="1.6"
                      />
                      <text x="-168" y="242" fill={palette.priest} fontSize="13" fontWeight="700">
                        Священническая линия (Левий · Чис 3)
                      </text>
                      {tribesScene.priestlyChain.slice(0, 6).map((p, idx) => (
                        <g
                          key={p.id}
                          className="g09-node--interactive"
                          data-spatial-hit="true"
                          role="button"
                          tabIndex={0}
                          aria-label={`${p.name.ru}: открыть сведения (Священническая линия)`}
                          onClick={e => handleOpenPerson(p, undefined, e.currentTarget)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleOpenPerson(p, undefined, e.currentTarget);
                            }
                          }}
                        >
                          <rect
                            x={-174 + (idx % 3) * 114}
                            y={250 + Math.floor(idx / 3) * 28}
                            width="108"
                            height="24"
                            rx="6"
                            fill="transparent"
                          />
                          <text
                            x={-168 + (idx % 3) * 114}
                            y={266 + Math.floor(idx / 3) * 28}
                            fill={palette.ink}
                            fontSize="12"
                            fontWeight="600"
                          >
                            • {p.name.ru}
                          </text>
                        </g>
                      ))}

                      <rect
                        x="-184"
                        y="340"
                        width="368"
                        height="114"
                        rx="12"
                        fill="url(#g09-card-grad)"
                        stroke={palette.messianic}
                        strokeWidth="1.8"
                      />
                      <text x="-168" y="366" fill={palette.goldLo} fontSize="13" fontWeight="700">
                        Мессианская линия (Иуда · Быт 49:10)
                      </text>
                      {tribesScene.messianicPreview.slice(0, 6).map((p, idx) => (
                        <g
                          key={p.id}
                          className="g09-node--interactive"
                          data-spatial-hit="true"
                          role="button"
                          tabIndex={0}
                          aria-label={`${p.name.ru}: открыть сведения (Мессианская линия)`}
                          onClick={e => handleOpenPerson(p, undefined, e.currentTarget)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleOpenPerson(p, undefined, e.currentTarget);
                            }
                          }}
                        >
                          <rect
                            x={-174 + (idx % 3) * 114}
                            y={374 + Math.floor(idx / 3) * 28}
                            width="108"
                            height="24"
                            rx="6"
                            fill="transparent"
                          />
                          <text
                            x={-168 + (idx % 3) * 114}
                            y={390 + Math.floor(idx / 3) * 28}
                            fill={p.role === 'messiah' ? palette.goldLo : palette.ink}
                            fontSize="12"
                            fontWeight={p.role === 'messiah' ? '700' : '600'}
                          >
                            {idx > 0 ? '→ ' : ''}{p.name.ru}
                          </text>
                        </g>
                      ))}
                    </g>
                  ) : tribesScene.landscapeLayout ? (
                    <g>
                      <rect
                        x="1220"
                        y="10"
                        width="224"
                        height="172"
                        rx="12"
                        fill="url(#g09-card-grad)"
                        stroke={palette.priest}
                        strokeWidth="1.6"
                      />
                      <text x="1234" y="34" fill={palette.priest} fontSize="12.2" fontWeight="700">
                        Священническая (Левий)
                      </text>
                      {tribesScene.priestlyChain.slice(0, 6).map((p, idx) => (
                        <g
                          key={p.id}
                          className="g09-node--interactive"
                          data-spatial-hit="true"
                          role="button"
                          tabIndex={0}
                          aria-label={`${p.name.ru}: открыть сведения (Священническая линия)`}
                          onClick={e => handleOpenPerson(p, undefined, e.currentTarget)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleOpenPerson(p, undefined, e.currentTarget);
                            }
                          }}
                        >
                          <rect
                            x={1230 + (idx % 2) * 102}
                            y={48 + Math.floor(idx / 2) * 32}
                            width="98"
                            height="26"
                            rx="6"
                            fill="transparent"
                          />
                          <text
                            x={1234 + (idx % 2) * 102}
                            y={65 + Math.floor(idx / 2) * 32}
                            fill={palette.ink}
                            fontSize="11.5"
                            fontWeight="600"
                          >
                            • {p.name.ru}
                          </text>
                        </g>
                      ))}

                      <rect
                        x="1456"
                        y="10"
                        width="224"
                        height="172"
                        rx="12"
                        fill="url(#g09-card-grad)"
                        stroke={palette.messianic}
                        strokeWidth="1.8"
                      />
                      <text x="1470" y="34" fill={palette.goldLo} fontSize="12.2" fontWeight="700">
                        Мессианская (Иуда)
                      </text>
                      {tribesScene.messianicPreview.slice(0, 6).map((p, idx) => (
                        <g
                          key={p.id}
                          className="g09-node--interactive"
                          data-spatial-hit="true"
                          role="button"
                          tabIndex={0}
                          aria-label={`${p.name.ru}: открыть сведения (Мессианская линия)`}
                          onClick={e => handleOpenPerson(p, undefined, e.currentTarget)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleOpenPerson(p, undefined, e.currentTarget);
                            }
                          }}
                        >
                          <rect
                            x={1466 + (idx % 2) * 102}
                            y={48 + Math.floor(idx / 2) * 32}
                            width="98"
                            height="26"
                            rx="6"
                            fill="transparent"
                          />
                          <text
                            x={1470 + (idx % 2) * 102}
                            y={65 + Math.floor(idx / 2) * 32}
                            fill={p.role === 'messiah' ? palette.goldLo : palette.ink}
                            fontSize="11.5"
                            fontWeight={p.role === 'messiah' ? '700' : '600'}
                          >
                            {idx > 0 ? '→ ' : ''}{p.name.ru}
                          </text>
                        </g>
                      ))}
                    </g>
                  ) : (
                    <>
                      {/* Levi Priestly Branch */}
                      <path
                        d="M 312 -132 C 348 -132, 356 -148, 392 -148"
                        fill="none"
                        stroke={palette.priest}
                        strokeWidth="2.4"
                      />
                      <g>
                        <rect
                          x="392"
                          y="-240"
                          width="246"
                          height="184"
                          rx="14"
                          fill="url(#g09-card-grad)"
                          stroke={palette.priest}
                          strokeWidth="1.8"
                          filter="url(#g09-card-shadow)"
                        />
                        <circle cx="416" cy="-212" r="14" fill={palette.paper0} stroke={palette.priest} strokeWidth="1.2" />
                        <SpatialIcon id="menorah" x={407} y={-221} size={18} color={palette.priest} />
                        <text x="438" y="-212" fill={palette.priest} fontSize="13.2" fontWeight="700">
                          Священническая линия
                        </text>
                        <text x="438" y="-195" fill={palette.inkSoft} fontSize="10">
                          Чис 3:5–10 · Левий отделён
                        </text>
                        <line x1="408" y1="-182" x2="622" y2="-182" stroke={palette.megaBorder} strokeWidth="1" />
                        {tribesScene.priestlyChain.slice(0, 6).map((p, idx) => (
                          <g
                            key={p.id}
                            className="g09-node--interactive"
                            data-spatial-hit="true"
                            role="button"
                            tabIndex={0}
                            aria-label={`${p.name.ru}: открыть сведения (Священническая линия)`}
                            onClick={e => handleOpenPerson(p, undefined, e.currentTarget)}
                            onKeyDown={e => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleOpenPerson(p, undefined, e.currentTarget);
                              }
                            }}
                          >
                            <rect
                              x={404 + (idx % 2) * 112}
                              y={-174 + Math.floor(idx / 2) * 26}
                              width="106"
                              height="24"
                              rx="6"
                              fill="transparent"
                            />
                            <text
                              x={410 + (idx % 2) * 112}
                              y={-158 + Math.floor(idx / 2) * 26}
                              fill={palette.ink}
                              fontSize="12"
                              fontWeight="600"
                            >
                              • {p.name.ru}
                            </text>
                          </g>
                        ))}
                        <text x="410" y="-70" fill={palette.inkFaint} fontSize="9.6">
                          Роды: Гирсониты · Каафиты · Мерариты
                        </text>
                      </g>

                      {/* Judah Messianic Branch */}
                      <path
                        d="M 356 10 C 374 10, 376 52, 392 52"
                        fill="none"
                        stroke={palette.messianic}
                        strokeWidth="2.6"
                      />
                      <g>
                        <rect
                          x="392"
                          y="-26"
                          width="246"
                          height="196"
                          rx="14"
                          fill="url(#g09-card-grad)"
                          stroke={palette.messianic}
                          strokeWidth="2"
                          filter="url(#g09-card-shadow)"
                        />
                        <circle cx="416" cy="2" r="14" fill={palette.paper0} stroke={palette.messianic} strokeWidth="1.2" />
                        <SpatialIcon id="crown" x={407} y={-7} size={18} color={palette.goldLo} />
                        <text x="438" y="2" fill={palette.goldLo} fontSize="13.2" fontWeight="700">
                          Мессианская линия
                        </text>
                        <text x="438" y="19" fill={palette.inkSoft} fontSize="10">
                          Быт 49:10 · Царь от Иуды
                        </text>
                        <line x1="408" y1="32" x2="622" y2="32" stroke={palette.megaBorder} strokeWidth="1" />
                        {tribesScene.messianicPreview.slice(0, 6).map((p, idx) => (
                          <g
                            key={p.id}
                            className="g09-node--interactive"
                            data-spatial-hit="true"
                            role="button"
                            tabIndex={0}
                            aria-label={`${p.name.ru}: открыть сведения (Мессианская линия)`}
                            onClick={e => handleOpenPerson(p, undefined, e.currentTarget)}
                            onKeyDown={e => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleOpenPerson(p, undefined, e.currentTarget);
                              }
                            }}
                          >
                            <rect
                              x={404 + (idx % 2) * 112}
                              y={40 + Math.floor(idx / 2) * 26}
                              width="106"
                              height="24"
                              rx="6"
                              fill="transparent"
                            />
                            <text
                              x={410 + (idx % 2) * 112}
                              y={56 + Math.floor(idx / 2) * 26}
                              fill={p.role === 'messiah' ? palette.goldLo : palette.ink}
                              fontSize="12"
                              fontWeight={p.role === 'messiah' ? '700' : '600'}
                            >
                              {idx > 0 ? '→ ' : ''}{p.name.ru}
                            </text>
                          </g>
                        ))}
                        <text x="410" y="148" fill={palette.inkSoft} fontSize="10" fontStyle="italic">
                          Нажмите имя для карточки L2
                        </text>
                      </g>
                    </>
                  )}

                  {/* Dominant Central Circular Medallion: Jacob (REF06) */}
                  <g
                    transform={`translate(${tribesScene.jacobCenter.cx}, ${tribesScene.jacobCenter.cy})`}
                    className="g09-node g09-node--interactive"
                    data-spatial-hit="true"
                    data-g09-jacob-center
                    data-g09-stop="jacob"
                    role="button"
                    tabIndex={0}
                    aria-label="Иаков (Израиль) — открыть карточку патриарха"
                    onClick={e => handleOpenPerson(tribesScene.jacob, '[data-g09-jacob-center]', e.currentTarget)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenPerson(tribesScene.jacob, '[data-g09-jacob-center]', e.currentTarget);
                      }
                    }}
                  >
                    <circle cx="0" cy="0" r={tribesScene.jacobCenter.r + 14} fill={palette.goldGlow} opacity={dark ? 0.14 : 0.24} />
                    <circle
                      cx="0"
                      cy="0"
                      r={tribesScene.jacobCenter.r}
                      fill="url(#g09-card-grad)"
                      stroke={palette.gold}
                      strokeWidth="3"
                      filter="url(#g09-card-shadow)"
                    />
                    <circle
                      cx="0"
                      cy="0"
                      r={tribesScene.jacobCenter.r - 9}
                      fill="none"
                      stroke={palette.goldHi}
                      strokeWidth="1.2"
                      strokeDasharray="3 4"
                      opacity="0.75"
                    />
                    <JacobPatriarchPortrait palette={palette} compact={isCompactStage} />
                    <text x="0" y={isCompactStage ? -6 : -2} textAnchor="middle" fill={palette.ink} fontSize={isCompactStage ? '19' : '22'} fontWeight="700">
                      Иаков
                    </text>
                    <text x="0" y={isCompactStage ? 14 : 18} textAnchor="middle" fill={palette.goldLo} fontSize="13" fontStyle="italic">
                      (Израиль)
                    </text>
                    {!isCompactStage && tribesScene.jacob.name.he && (
                      <text x="0" y="38" textAnchor="middle" fill={palette.goldLo} fontSize="11.5" opacity="0.88">
                        {tribesScene.jacob.name.he}
                      </text>
                    )}
                    <text x="0" y={isCompactStage ? 35 : 56} textAnchor="middle" fill={palette.inkSoft} fontSize="10.5">
                      12 сыновей · Быт 35
                    </text>
                    {!isCompactStage && (
                      <text x="0" y="74" textAnchor="middle" fill={palette.inkFaint} fontSize="9.8">
                        {tribesScene.jacob.chronology?.mt?.birthAM
                          ? `AM ${tribesScene.jacob.chronology.mt.birthAM}–${tribesScene.jacob.chronology.mt.deathAM ?? '?'}`
                          : 'Патриарх'}
                      </text>
                    )}
                  </g>

                  {/* 12 Differentiated Symbolic Tribe Nodes */}
                  {tribesScene.sons.map(son => {
                    const accent = son.messianic
                      ? palette.messianic
                      : son.priestly
                        ? palette.priest
                        : palette.patriarch;
                    const motherReviewed = son.motherRelation?.evidence.refsStatus === 'editorially-reviewed';
                    const isFocused = activeId === son.id;
                    const dimmedByFilter = showLineage !== 'all' && !activeClusterMemberIds.has(son.id);
                    return (
                      <g
                        key={son.id}
                        opacity={dimmedByFilter ? 0.28 : 1}
                        className="g09-node g09-node--interactive"
                        data-spatial-hit="true"
                        data-g09-tribe-son={son.id}
                        data-g09-stop={son.id}
                        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
                        aria-current={centeredId === son.id ? 'location' : undefined}
                        role="button"
                        tabIndex={0}
                        aria-label={`${son.order}. ${son.person.name.ru} (${son.ref}) — открыть сведения`}
                        onClick={e =>
                          handleOpenPerson(son.person, `[data-g09-tribe-son="${son.id}"]`, e.currentTarget)
                        }
                        onKeyDown={e => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenPerson(son.person, `[data-g09-tribe-son="${son.id}"]`, e.currentTarget);
                          }
                        }}
                      >
                        {relief && <PlateSides box={son} radius={16}
                          depth={centeredId === son.id ? 15 : 9} />}
                        <StarPoint x={son.x} y={son.y} w={son.w} h={son.h} ink={palette.ink} />
                        <rect
                          x={son.x}
                          y={son.y}
                          width={son.w}
                          height={son.h}
                          rx="16"
                          fill="url(#g09-card-grad)"
                          stroke={isFocused ? palette.goldHi : accent}
                          strokeWidth={son.messianic || son.priestly || isFocused ? '2.4' : '1.6'}
                          filter="url(#g09-card-shadow)"
                        />
                        {/* Order Number Circle */}
                        <circle
                          cx={son.x + 17}
                          cy={son.y + 18}
                          r="10.5"
                          fill={accent}
                        />
                        <text
                          x={son.x + 17}
                          y={son.y + 21.5}
                          textAnchor="middle"
                          data-g09-order=""
                          fill={dark ? palette.paper1 : palette.paper0}
                          fontSize="11"
                          fontWeight="700"
                        >
                          {son.order}
                        </text>
                        {/* Symbolic Tribe Emblem */}
                        <circle
                          cx={son.x + son.w - 20}
                          cy={son.y + 22}
                          r="13"
                          fill={palette.paper0}
                          stroke={accent}
                          strokeWidth="1.1"
                        />
                        <SpatialIcon
                          id={son.icon}
                          x={son.x + son.w - 28}
                          y={son.y + 14}
                          size={16}
                          color={accent}
                        />
                        <text
                          x={son.x + 32}
                          y={son.y + 24}
                          fill={palette.ink}
                          fontSize="15.2"
                          fontWeight="700"
                        >
                          {son.person.name.ru}
                        </text>
                        <text x={son.x + 13} y={son.y + 45} fill={palette.inkSoft} fontSize="10.8">
                          {compactSvgLabel(son.ref, 22)}
                        </text>
                        <text
                          x={son.x + 13}
                          y={son.y + 62}
                          fill={motherReviewed ? palette.patriarch : palette.inkFaint}
                          fontSize="10.2"
                        >
                          {motherReviewed
                            ? `Мать: ${son.scriptureMother}`
                            : `${son.scriptureMother} (без карточки)`}
                        </text>
                      </g>
                    );
                  })}
                </g>
              )}

              {/* ── LEVEL 1: ABRAHAM'S FAMILY (REF09) ── */}
              {sceneLevel === 'l1' && abrahamScene && (
                <g data-g09-scene="l1-abraham-family">
                  {/* Editorial Stage Title + Context + Draft Branch Callouts */}
                  {abrahamScene.compactLayout ? (
                    <g aria-hidden="true" pointerEvents="none">
                      <text x="0" y="-36" textAnchor="middle" fill={palette.ink} fontSize="19" fontWeight="700">
                        Авраам и его семья
                      </text>
                      <text x="0" y="-17" textAnchor="middle" fill={palette.goldLo} fontSize="11.2" fontStyle="italic">
                        Бытие 12–36 · Четыре поколения
                      </text>
                    </g>
                  ) : abrahamScene.landscapeLayout ? (
                    <g aria-hidden="true" pointerEvents="none">
                      <text x="0" y="-26" textAnchor="start" fill={palette.ink} fontSize="18" fontWeight="700">
                        Авраам и его семья
                      </text>
                      <text x="206" y="-26" textAnchor="start" fill={palette.goldLo} fontSize="11.2" fontStyle="italic">
                        Бытие 12–36 · До двенадцати сыновей Иакова
                      </text>
                    </g>
                  ) : (
                    <g aria-hidden="true" pointerEvents="none">
                      <text x="0" y="-86" textAnchor="middle" fill={palette.ink} fontSize="24" fontWeight="700">
                        Авраам и его семья
                      </text>
                      <text x="0" y="-63" textAnchor="middle" fill={palette.goldLo} fontSize="12" fontStyle="italic">
                        Бытие 12–36 · От Авраама и Сарры до двенадцати сыновей Иакова
                      </text>
                      <EditorialOrnament cx={0} y={-44} span={175} color={palette.gold} />

                      {/* Left Editorial Covenant Box (REF09) */}
                      <rect
                        x="-494"
                        y="-24"
                        width="232"
                        height="122"
                        rx="14"
                        fill={palette.paper0}
                        fillOpacity={dark ? 0.65 : 0.85}
                        stroke={palette.gold}
                        strokeWidth="1.2"
                      />
                      <g transform="translate(-378, 8)">
                        <AbrahamCovenantVignette palette={palette} />
                      </g>
                      <text x="-378" y="42" textAnchor="middle" fill={palette.ink} fontSize="12.5" fontWeight="700">
                        Род обетования
                      </text>
                      <text x="-378" y="60" textAnchor="middle" fill={palette.inkSoft} fontSize="10">
                        «Взгляни на небо и сосчитай звёзды…
                      </text>
                      <text x="-378" y="75" textAnchor="middle" fill={palette.inkSoft} fontSize="10">
                        столько будет у тебя потомков»
                      </text>
                      <text x="-378" y="90" textAnchor="middle" fill={palette.goldLo} fontSize="9.8" fontStyle="italic">
                        Быт 15:5 · Начало избранного народа
                      </text>

                      {/* Honest v2-draft peripheral lineage markers */}
                      <path
                        d="M -214 28 C -250 84, -278 158, -320 176"
                        fill="none"
                        stroke={palette.cainite}
                        strokeWidth="1.4"
                        strokeDasharray="4 4"
                        opacity="0.7"
                      />
                      <rect
                        x="-494"
                        y="176"
                        width="224"
                        height="58"
                        rx="12"
                        fill={palette.paper0}
                        stroke={palette.cainite}
                        strokeWidth="1.3"
                        strokeDasharray="4 3"
                      />
                      <text x="-478" y="199" fill={palette.cainite} fontSize="12" fontWeight="700">
                        Агарь → Измаил
                      </text>
                      <text x="-478" y="219" fill={palette.inkFaint} fontSize="10">
                        Быт 16:1–16 · на проверке
                      </text>

                      <path
                        d="M 214 18 C 300 18, 345 48, 345 42"
                        fill="none"
                        stroke={palette.inkFaint}
                        strokeWidth="1.4"
                        strokeDasharray="4 4"
                        opacity="0.7"
                      />
                      <rect
                        x="258"
                        y="42"
                        width="216"
                        height="56"
                        rx="12"
                        fill={palette.paper0}
                        stroke={palette.inkFaint}
                        strokeWidth="1.2"
                        strokeDasharray="4 3"
                      />
                      <text x="274" y="64" fill={palette.inkSoft} fontSize="12" fontWeight="700">
                        Хеттура → Мадиам
                      </text>
                      <text x="274" y="83" fill={palette.inkFaint} fontSize="10">
                        Быт 25:1–4 · на проверке
                      </text>
                    </g>
                  )}

                  {/* Maternal Group Frames (Desktop & Landscape REF09 — houses all 12 real sons cleanly) */}
                  {abrahamScene.maternalGroups.map(grp => {
                    const grpCol = toneColor(grp.toneColorKey, palette);
                    return (
                      <g key={`mgrp-${grp.id}`} aria-hidden="true" pointerEvents="none">
                        <rect
                          x={grp.x}
                          y={grp.y}
                          width={grp.w}
                          height={grp.h}
                          rx="14"
                          fill={palette.paper0}
                          fillOpacity={dark ? 0.55 : 0.72}
                          stroke={grpCol}
                          strokeWidth={grp.draft ? '1.4' : '1.9'}
                          strokeDasharray={grp.draft ? '5 4' : undefined}
                        />
                        <text
                          x={grp.x + 12}
                          y={grp.y + (abrahamScene.landscapeLayout ? 22 : 22)}
                          fill={grp.draft ? palette.inkSoft : grpCol}
                          fontSize={abrahamScene.landscapeLayout ? '11.5' : '12.5'}
                          fontWeight="700"
                        >
                          {abrahamScene.landscapeLayout ? `${grp.title} · ${grp.subtitle}` : grp.title}
                        </text>
                        {!abrahamScene.landscapeLayout && (
                          <text
                            x={grp.x + 14}
                            y={grp.y + 39}
                            fill={palette.inkFaint}
                            fontSize="9.8"
                          >
                            {grp.subtitle}
                          </text>
                        )}
                        {grp.extraNote && (
                          <text
                            x={grp.x + 14}
                            y={grp.y + grp.h - 12}
                            fill={palette.inkFaint}
                            fontSize="9.6"
                            fontStyle="italic"
                          >
                            {grp.extraNote}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Parent Edges (non-overlapping orthogonal geometry; compact 20x20 hit badges) */}
                  {abrahamScene.parentEdges.map((edge, idx) => {
                    const isMother = edge.role === 'mother';
                    const edgeColor = isMother ? palette.patriarch : palette.gold;
                    const rel = edge.relation;
                    return (
                      <g key={`pe-${idx}`}>
                        <path
                          d={edge.path}
                          fill="none"
                          stroke={edgeColor}
                          strokeWidth={isMother ? '1.5' : '2.1'}
                          strokeDasharray={isMother ? '4 4' : undefined}
                          opacity={edge.to.tier >= 4 ? 0.65 : 0.9}
                          pointerEvents="none"
                        />
                        {rel && (edge.to.tier < 4 || abrahamScene.compactLayout) && (
                          <g
                            className="g09-node--interactive"
                            data-spatial-hit="true"
                            data-g09-relation-hit={rel.id}
                            role="button"
                            tabIndex={0}
                            aria-label={`Основание связи: ${edge.from.person.name.ru} → ${edge.to.person.name.ru}`}
                            onClick={e => {
                              e.currentTarget.focus({ preventScroll: true });
                              onInspectRelation(rel);
                            }}
                            onKeyDown={e => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.currentTarget.focus({ preventScroll: true });
                                onInspectRelation(rel);
                              }
                            }}
                          >
                            <circle
                              cx={edge.badgeX}
                              cy={edge.badgeY}
                              r="9"
                              fill={palette.cardTop}
                              stroke={edgeColor}
                              strokeWidth="1.5"
                            />
                            <circle cx={edge.badgeX} cy={edge.badgeY} r="2.6" fill={edgeColor} />
                            <title>Основание связи: {edge.from.person.name.ru} → {edge.to.person.name.ru}</title>
                          </g>
                        )}
                      </g>
                    );
                  })}

                  {/* Spouse Pair Connectors */}
                  {abrahamScene.spousePairs.map((pair, idx) => {
                    const rel = pair.relation;
                    return (
                      <g key={`sp-${idx}`}>
                        <path
                          d={pair.path}
                          fill="none"
                          stroke={palette.relation}
                          strokeWidth="2"
                          strokeDasharray="3 3"
                          pointerEvents="none"
                        />
                        <g
                          className={rel ? 'g09-node--interactive' : undefined}
                          data-spatial-hit={rel ? 'true' : undefined}
                          data-g09-relation-hit={rel ? rel.id : undefined}
                          role={rel ? 'button' : undefined}
                          tabIndex={rel ? 0 : undefined}
                          aria-label={rel ? `Супружеская связь: ${pair.from.person.name.ru} — ${pair.to.person.name.ru}` : undefined}
                          onClick={e => {
                            if (rel) {
                              e.currentTarget.focus({ preventScroll: true });
                              onInspectRelation(rel);
                            }
                          }}
                          onKeyDown={e => {
                            if (rel && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              e.currentTarget.focus({ preventScroll: true });
                              onInspectRelation(rel);
                            }
                          }}
                        >
                          <circle cx={pair.badgeX} cy={pair.badgeY} r="10" fill={palette.cardTop} stroke={palette.relation} strokeWidth="1.4" />
                          <text x={pair.badgeX} y={pair.badgeY + 4} textAnchor="middle" fill={palette.inkSoft} fontSize="11">⚭</text>
                        </g>
                      </g>
                    );
                  })}

                  {/* Mobile Compact Maternal Section Banners (rendered above edges so lines pass behind cleanly) */}
                  {abrahamScene.compactLayout && abrahamScene.compactSectionHeaders.length > 0 && (
                    <g aria-hidden="true" pointerEvents="none">
                      {abrahamScene.compactSectionHeaders.map(sec => {
                        const secCol = toneColor(sec.toneColorKey, palette);
                        return (
                          <g key={`csh-${sec.id}`}>
                            <rect
                              x="-176"
                              y={sec.y - 12}
                              width="352"
                              height="24"
                              rx="8"
                              fill={palette.paper0}
                              stroke={secCol}
                              strokeWidth={sec.draft ? '1.1' : '1.4'}
                              strokeDasharray={sec.draft ? '4 3' : undefined}
                            />
                            <text
                              x="0"
                              y={sec.y + 4}
                              textAnchor="middle"
                              fill={sec.draft ? palette.inkSoft : secCol}
                              fontSize="11.5"
                              fontWeight="700"
                            >
                              {sec.title}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  )}

                  {/* Person Cards (including all 12 sons) */}
                  {abrahamScene.placements.map(item => {
                    const accent = item.person.gender === 'f' ? palette.cainite : palette.gold;
                    const years = item.person.chronology?.mt?.lifespan
                      ? ` · ${item.person.chronology.mt.lifespan} л.`
                      : '';
                    const dimmedByFilter = showLineage !== 'all' && !activeClusterMemberIds.has(item.person.id);
                    if (item.compactChip) {
                      return (
                        <g
                          key={item.person.id}
                          opacity={dimmedByFilter ? 0.28 : 1}
                          className="g09-node g09-node--interactive"
                          data-spatial-hit="true"
                          data-g09-family-person={item.person.id}
                          data-g09-stop={item.person.id}
                          aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
                          aria-current={centeredId === item.person.id ? 'location' : undefined}
                          role="button"
                          tabIndex={0}
                          aria-label={`${item.person.name.ru}${item.note ? ` (${item.note})` : ''}`}
                          onClick={e =>
                            handleOpenPerson(item.person, `[data-g09-family-person="${item.person.id}"]`, e.currentTarget)
                          }
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleOpenPerson(item.person, `[data-g09-family-person="${item.person.id}"]`, e.currentTarget);
                            }
                          }}
                        >
                          {relief && <PlateSides box={item} radius={10}
                            depth={centeredId === item.person.id ? 15 : 9} />}
                          <StarPoint x={item.x} y={item.y} w={item.w} h={item.h} ink={palette.ink} />
                          <rect
                            x={item.x}
                            y={item.y}
                            width={item.w}
                            height={item.h}
                            rx="10"
                            fill="url(#g09-card-grad)"
                            stroke={activeId === item.person.id ? palette.goldHi : accent}
                            strokeWidth={activeId === item.person.id ? '2.4' : '1.4'}
                          />
                          <circle
                            cx={item.x + item.w - 17}
                            cy={item.y + item.h / 2}
                            r="11"
                            fill={palette.paper0}
                            stroke={accent}
                            strokeWidth="1"
                          />
                          <SpatialIcon
                            id={item.icon}
                            x={item.x + item.w - 24}
                            y={item.y + item.h / 2 - 7}
                            size={14}
                            color={accent}
                          />
                          <text x={item.x + 10} y={item.y + 21} fill={palette.ink} fontSize="12.2" fontWeight="700">
                            {compactSvgLabel(item.person.name.ru, 12)}
                          </text>
                          <text x={item.x + 10} y={item.y + 38} fill={palette.inkSoft} fontSize="9.4">
                            {compactSvgLabel(item.note ?? item.person.ref, 14)}
                          </text>
                        </g>
                      );
                    }

                    return (
                      <g
                        key={item.person.id}
                        opacity={dimmedByFilter ? 0.28 : 1}
                        className="g09-node g09-node--interactive"
                        data-spatial-hit="true"
                        data-g09-family-person={item.person.id}
                        data-g09-stop={item.person.id}
                        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
                        aria-current={centeredId === item.person.id ? 'location' : undefined}
                        role="button"
                        tabIndex={0}
                        aria-label={`${item.person.name.ru}${item.note ? ` (${item.note})` : ''}`}
                        onClick={e =>
                          handleOpenPerson(item.person, `[data-g09-family-person="${item.person.id}"]`, e.currentTarget)
                        }
                        onKeyDown={e => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenPerson(item.person, `[data-g09-family-person="${item.person.id}"]`, e.currentTarget);
                          }
                        }}
                      >
                        {relief && <PlateSides box={item} radius={13}
                          depth={centeredId === item.person.id ? 15 : 9} />}
                        <StarPoint x={item.x} y={item.y} w={item.w} h={item.h} ink={palette.ink} />
                        <rect
                          x={item.x}
                          y={item.y}
                          width={item.w}
                          height={item.h}
                          rx="13"
                          fill="url(#g09-card-grad)"
                          stroke={activeId === item.person.id ? palette.goldHi : accent}
                          strokeWidth={activeId === item.person.id ? '2.6' : '1.8'}
                          filter="url(#g09-card-shadow)"
                        />
                        {item.tier < (abrahamScene.compactLayout ? 5 : 4) ? (
                          <FamilyMiniature personId={item.person.id}
                            x={item.x + item.w - (abrahamScene.landscapeLayout ? 23 : 29)}
                            y={item.y + (abrahamScene.landscapeLayout ? 23 : 30)}
                            size={abrahamScene.landscapeLayout ? 36 : 46} />
                        ) : (
                          <g>
                            <circle
                              cx={item.x + item.w - (abrahamScene.compactLayout ? 19 : 22)}
                              cy={item.y + (abrahamScene.compactLayout ? 22 : 23)}
                              r={abrahamScene.compactLayout ? '11.5' : '13'}
                              fill={palette.paper0}
                              stroke={accent}
                              strokeWidth="1.15"
                            />
                            <SpatialIcon
                              id={item.icon}
                              x={item.x + item.w - (abrahamScene.compactLayout ? 26.5 : 30)}
                              y={item.y + (abrahamScene.compactLayout ? 14.5 : 15)}
                              size={abrahamScene.compactLayout ? 15 : 16}
                              color={accent}
                            />
                          </g>
                        )}
                        <text
                          x={item.x + (abrahamScene.compactLayout ? 10 : 12)}
                          y={item.y + (abrahamScene.compactLayout ? 29 : abrahamScene.landscapeLayout ? 25 : 26)}
                          fill={palette.ink}
                          fontSize={abrahamScene.compactLayout ? '15.8' : abrahamScene.landscapeLayout ? '14.2' : '14.5'}
                          fontWeight="700"
                        >
                          {abrahamScene.compactLayout || abrahamScene.landscapeLayout
                            ? compactSvgLabel(item.person.name.ru, 13)
                            : item.person.name.ru}
                        </text>
                        {item.note && (
                          <text
                            x={item.x + (abrahamScene.compactLayout ? 10 : 12)}
                            y={item.y + (abrahamScene.compactLayout ? 51 : abrahamScene.landscapeLayout ? 43 : 46)}
                            fill={palette.inkSoft}
                            fontSize={abrahamScene.compactLayout ? '11.8' : abrahamScene.landscapeLayout ? '10.6' : '10.5'}
                          >
                            {compactSvgLabel(item.note, item.tier >= (abrahamScene.compactLayout ? 5 : 4) ? 19 : abrahamScene.compactLayout ? 14 : 18)}
                          </text>
                        )}
                        <text
                          x={item.x + (abrahamScene.compactLayout ? 10 : 12)}
                          y={item.y + (abrahamScene.compactLayout ? 72 : abrahamScene.landscapeLayout ? 58 : 66)}
                          fill={palette.inkFaint}
                          fontSize={abrahamScene.compactLayout ? '10.8' : abrahamScene.landscapeLayout ? '9.6' : '9.8'}
                        >
                          {compactSvgLabel(`${item.person.ref}${years}`, abrahamScene.compactLayout || abrahamScene.landscapeLayout ? 20 : 16)}
                        </text>
                        {!abrahamScene.compactLayout && !abrahamScene.landscapeLayout && item.person.name.he && (
                          <text
                            x={item.x + item.w - 12}
                            y={item.y + 66}
                            textAnchor="end"
                            fill={palette.goldLo}
                            fontSize="10.5"
                            opacity="0.85"
                          >
                            {item.person.name.he.split(/\s+/)[0]}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Honest editorial note */}
                  {abrahamScene.compactLayout ? (
                    <g data-g09-family-footnote>
                      <text x="0" y="1502" textAnchor="middle" fill={palette.inkSoft} fontSize="11.2" fontStyle="italic">
                        Для Агари, Измаила, Валлы, Зелфы и Дины
                      </text>
                      <text x="0" y="1520" textAnchor="middle" fill={palette.inkSoft} fontSize="11.2" fontStyle="italic">
                        отдельные карточки ещё не подготовлены.
                      </text>
                    </g>
                  ) : abrahamScene.landscapeLayout ? (
                    <text x="494" y="252" textAnchor="start" fill={palette.inkSoft} fontSize="10.5" fontStyle="italic" data-g09-family-footnote>
                      {abrahamScene.pendingNotes[0]}
                    </text>
                  ) : (
                    <text x="0" y="814" textAnchor="middle" fill={palette.inkSoft} fontSize="11" fontStyle="italic" data-g09-family-footnote>
                      {abrahamScene.pendingNotes[0]}
                    </text>
                  )}
                </g>
              )}

              {/* ── LEVEL 1: GENERAL / GOSPEL CLUSTER BRANCH ── */}
              {sceneLevel === 'l1' && branchScene && (
                <g data-g09-scene={`l1-${branchScene.cluster.id}`}>
                  <g aria-hidden="true" pointerEvents="none">
                    {branchScene.stageMode === 'landscape' ? (
                      <>
                        <text x="0" y="-42" textAnchor="start" fill={palette.ink} fontSize="18" fontWeight="700">
                          {branchScene.cluster.label}
                        </text>
                        <text x="0" y="-22" textAnchor="start" fill={palette.goldLo} fontSize="11.2" fontStyle="italic">
                          {branchScene.mode === 'gospel' ? 'Порядок имён на схеме' : branchScene.cluster.subtitle} · {branchScene.cards.length}
                        </text>
                      </>
                    ) : (
                      <>
                        <text
                          x={(branchScene.bounds.minX + branchScene.bounds.maxX) / 2}
                          y="-58"
                          textAnchor="middle"
                          fill={palette.ink}
                          fontSize={branchScene.stageMode === 'portrait' ? '18.5' : '22'}
                          fontWeight="700"
                        >
                          {branchScene.cluster.label}
                        </text>
                        <text
                          x={(branchScene.bounds.minX + branchScene.bounds.maxX) / 2}
                          y="-36"
                          textAnchor="middle"
                          fill={palette.goldLo}
                          fontSize="11.5"
                          fontStyle="italic"
                        >
                          {branchScene.mode === 'gospel' ? 'Порядок имён на схеме' : branchScene.cluster.subtitle} · {branchScene.cards.length}
                        </text>
                      </>
                    )}
                  </g>
                  {branchScene.edges.map((edge, idx) => {
                    const edgeColor = edge.role === 'sequence' ? toneColor(branchScene.cluster.tone, palette)
                      : edge.role === 'legal' ? palette.matthew
                      : edge.role === 'mother' ? palette.patriarch : palette.gold;
                    const disputed = edge.relation?.evidence.confidence === 'disputed';
                    const pending = edge.relation?.evidence.refsStatus === 'relation-level-review-pending';
                    const connected = centeredId === edge.fromId || centeredId === edge.toId;
                    const showBadge = Boolean(
                      edge.relation &&
                        branchScene.mode === 'grid' &&
                        branchScene.cluster.admittedCount <= 28,
                    );
                    return (
                      <g key={`be-${idx}`} data-g09-branch-edge={edge.role}>
                        <path
                          d={edge.path}
                          fill="none"
                          stroke={edgeColor}
                          markerMid={edge.role === 'sequence' ? 'url(#g09-order)' : undefined}
                          data-g09-evidence={disputed ? 'disputed' : pending ? 'pending' : undefined}
                          strokeWidth={connected ? 3.2 : edge.role === 'mother' ? 1.4 : 1.6}
                          strokeDasharray={disputed ? '2 4' : edge.role === 'legal' ? '8 3' :
                            pending ? '5 3 1 3' : edge.role === 'mother' ? '4 4' : undefined}
                          opacity={connected ? 1 : 0.7}
                          pointerEvents="none"
                        />
                        {showBadge && edge.relation && (
                          <g
                            className="g09-node--interactive"
                            data-spatial-hit="true"
                            data-g09-relation-hit={edge.relation.id}
                            role="button"
                            tabIndex={0}
                            aria-label={`Основание связи: ${persons.find(p => p.id === edge.fromId)?.name.ru} → ${persons.find(p => p.id === edge.toId)?.name.ru}`}
                            onClick={e => {
                              e.currentTarget.focus({ preventScroll: true });
                              if (edge.relation) onInspectRelation(edge.relation);
                            }}
                            onKeyDown={e => {
                              if ((e.key === 'Enter' || e.key === ' ') && edge.relation) {
                                e.preventDefault();
                                e.currentTarget.focus({ preventScroll: true });
                                onInspectRelation(edge.relation);
                              }
                            }}
                          >
                            <circle
                              cx={edge.badgeX}
                              cy={edge.badgeY}
                              r="7.5"
                              fill={palette.cardTop}
                              stroke={edgeColor}
                              strokeWidth="1.4"
                            />
                            <circle cx={edge.badgeX} cy={edge.badgeY} r="2.2" fill={edgeColor} />
                          </g>
                        )}
                      </g>
                    );
                  })}
                  {branchScene.cards.map(card => {
                    const compactCard = branchScene.stageMode !== 'desktop';
                    const note = branchNotes.get(card.person.id);
                    const nameLimit = compactCard ? 16 : 22;
                    const refLimit = compactCard ? 20 : 26;
                    const cardTitle = `${branchScene.mode === 'gospel' ? `${card.order}. ` : ''}${card.person.name.ru}`;
                    // A kinship qualifier distinguishes namesakes. Use the spare line
                    // on ordinary cards, never the line reserved for an evidence note.
                    const splitName = !note && branchScene.mode === 'grid' && cardTitle.length > 16
                      ? /^(.+?) \(([^()]+)\)$/.exec(cardTitle) : null;
                    const passage = card.ref ?? card.person.ref;
                    return (
                      <g
                        key={`${card.person.id}-${card.order}`}
                        className="g09-node g09-node--interactive"
                        data-spatial-hit="true"
                        data-g09-card={card.person.id}
                        data-g09-stop={card.person.id}
                        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
                        aria-current={centeredId === card.person.id ? 'location' : undefined}
                        role="button"
                        tabIndex={0}
                        aria-label={`${cardTitle} (${card.ref ?? card.person.ref})${note ? ' · ' + note.label : ''} — открыть сведения`}
                        onClick={e =>
                          handleOpenPerson(card.person, `[data-g09-card="${card.person.id}"]`, e.currentTarget)
                        }
                        onKeyDown={e => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenPerson(card.person, `[data-g09-card="${card.person.id}"]`, e.currentTarget);
                          }
                        }}
                      >
                        {relief && <PlateSides box={card} radius={12}
                          depth={centeredId === card.person.id ? 15 : 9} />}
                        <StarPoint x={card.x} y={card.y} w={card.w} h={card.h} ink={palette.ink} />
                        <rect
                          x={card.x}
                          y={card.y}
                          width={card.w}
                          height={card.h}
                          rx="12"
                          fill="url(#g09-card-grad)"
                          stroke={activeId === card.person.id ? palette.goldHi : toneColor(branchScene.cluster.tone, palette)}
                          strokeWidth={activeId === card.person.id ? '2.4' : '1.6'}
                          filter="url(#g09-card-shadow)"
                        />
                        <text
                          x={card.x + 11}
                          y={card.y + (note || splitName ? 21 : 26)}
                          fill={palette.ink}
                          fontSize={compactCard ? '12.6' : '13.5'}
                          fontWeight="700"
                        >
                          {compactSvgLabel(splitName?.[1] ?? cardTitle, nameLimit)}
                        </text>
                        {splitName && (
                          <text x={card.x + 11} y={card.y + 39} fontSize="11.5" fill={palette.ink}>
                            {splitName[2]}
                          </text>
                        )}
                        <text
                          x={card.x + 11}
                          y={card.y + (note ? 39 : splitName ? 57 : 46)}
                          fill={palette.inkSoft}
                          fontSize={compactCard ? '10' : '10.5'}
                        >
                          {compactSvgLabel(splitName ? passage?.split(';')[0] : passage, refLimit)}
                        </text>
                        {note && (
                          <text x={card.x + 11} y={card.y + 57} fontSize="11.5" fontStyle="italic"
                            data-g09-card-note="" fill={palette.ink}>
                            {note.caption ?? note.label}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              )}
            </g>
            <g ref={namesLayer} className="g09-star-names" aria-hidden="true" pointerEvents="none" />
          </svg>

          {showEmptyFilterNotice && activeCluster && (
            <div className="g09-empty-filter" data-g09-empty-filter role="status" aria-live="polite">
              <span>
                В группе «{activeCluster.label}» нет персон для текущего фильтра линии.
              </span>
              <button
                type="button"
                className="g09-btn g09-btn--accent"
                onClick={() => onChangeLineage('all')}
              >
                Показать все линии
              </button>
            </div>
          )}

          {/* Compact Landscape Navigation Strip (844×390) */}
          {isLandscapeStage && (
            <div className="g09-landscape-nav" data-g09-landscape-nav role="group" aria-label="Управление камерой">
              <button
                type="button"
                className="g09-btn"
                onClick={handleResetOverview}
                data-g09-landscape-start
                aria-label="В начало"
              >
                В начало
              </button>
              <button
                type="button"
                className="g09-btn"
                onClick={() => zoomAtPoint(0.84)}
                aria-label="Отдалить"
              >
                −
              </button>
              <button
                type="button"
                className="g09-btn"
                onClick={() => zoomAtPoint(1.18)}
                aria-label="Приблизить"
              >
                +
              </button>
              <button
                type="button"
                className="g09-btn g09-btn--icon"
                onClick={fitCurrentScene}
                aria-label="Вместить"
                title="Вместить"
              >
                <FitViewIcon />
              </button>
              {projectionControls}
            </div>
          )}
          {tourBanner}
          </div>

          {isCompactStage && <div className="g09-portrait-nav">{stepper}{projectionControls}</div>}
          {/* Dedicated Non-Overlapping Stage Footer: Legend + Honest Scope Footnote (REF04) */}
          <div className="g09-stage-footer">
            <div className="g09-legend" aria-label="Легенда линий">
              <span><i style={{ background: palette.messianic }} /> Мессианская линия</span>
              <span><i style={{ background: palette.patriarch }} /> Патриархи</span>
              <span><i style={{ background: palette.matthew }} /> Матфей 1 · по закону</span>
              <span><i style={{ background: palette.luke }} /> Лука 3</span>
              <span><i style={{ background: palette.cainite }} /> Народы / побочные</span>
              <span><i className="is-dashed" style={{ borderColor: palette.goldLo }} /> Перерыв поколений / материнская</span>
            </div>
            {sceneLevel === 'l0' && (
              <div className="g09-stage-footnote" data-g09-unpopulated-footnote="stage">
                <strong>Пока без карточек</strong>{' '}
                {UNPOPULATED_DRAFT_CLUSTERS.map(item => `${item.label} (${item.ref})`).join(' · ')}
              </div>
            )}
          </div>
        </div>

        {/* Right Navigator Panel (REF04) — yields cleanly when L2 DetailPanel or RelationshipInspector is open */}
        {rightOpen && !hasActiveDrawer && (
          <aside className="g09-right-rail" aria-label="Навигатор и фильтры">
            <div className="g09-rail-header g09-rail-header--right">
              <button
                type="button"
                className="g09-icon-btn"
                onClick={() => setRightOpen(false)}
                aria-label="Свернуть навигатор"
              >
                »
              </button>
              <span>Навигатор</span>
            </div>

            {stageMode === 'desktop' && projectionControls}

            {/* Live Minimap (faithful geometry for both L0 & L1 scenes) */}
            <div className="g09-minimap-box">
              <div className="g09-minimap-box__label">Мини-карта · тяните рамку</div>
              <svg
                className="g09-minimap"
                viewBox={`0 0 ${minimapTransform.mw} ${minimapTransform.mh}`}
                tabIndex={0}
                role="group"
                aria-label="Мини-карта положения. Стрелки сдвигают схему, плюс и минус меняют масштаб, ноль возвращает обзор"
                onKeyDown={handleSvgKeyDown}
                onPointerDown={startMiniDrag}
                onPointerMove={moveMiniDrag}
                onPointerUp={event => { moveMiniDrag(event); stopMiniDrag(event); }}
                onPointerCancel={stopMiniDrag}
                onLostPointerCapture={stopMiniDrag}
              >
                <rect x="0" y="0" width={minimapTransform.mw} height={minimapTransform.mh} rx="8" fill={palette.paper1} />
                {sceneLevel === 'l0' ? (
                  <>
                    <line
                      x1={(isLandscapeStage ? (sceneData.anchors[0]?.x ?? 0) : isCompactStage ? -128 : 0) * minimapTransform.s + minimapTransform.ox}
                      y1={(isLandscapeStage ? ((sceneData.anchors[0]?.y ?? 14) + (sceneData.anchors[0]?.h ?? 54) / 2) : (sceneData.anchors[0]?.y ?? 0)) * minimapTransform.s + minimapTransform.oy}
                      x2={(isLandscapeStage ? ((sceneData.anchors[sceneData.anchors.length - 1]?.x ?? 1800) + (sceneData.anchors[sceneData.anchors.length - 1]?.w ?? 210)) : isCompactStage ? -128 : 0) * minimapTransform.s + minimapTransform.ox}
                      y2={(isLandscapeStage ? ((sceneData.anchors[0]?.y ?? 14) + (sceneData.anchors[0]?.h ?? 54) / 2) : ((sceneData.anchors[sceneData.anchors.length - 1]?.y ?? 1130) + 40)) * minimapTransform.s + minimapTransform.oy}
                      stroke={palette.gold}
                      strokeWidth="2"
                    />
                    <g transform={`translate(${minimapTransform.ox} ${minimapTransform.oy}) scale(${minimapTransform.s})`}>
                      {sceneData.clusters.map(cluster => {
                        const anchor = sceneData.anchors.find(a => a.id === cluster.anchorId);
                        if (!anchor) return null;
                        const color = toneColor(cluster.tone, palette);
                        return (
                          <g key={cluster.id} stroke={color} fill={color} opacity="0.7">
                            <line x1={isCompactStage ? anchor.x + 25 : anchor.x + anchor.w / 2}
                              y1={isCompactStage ? cluster.y + cluster.h / 2 : anchor.y + anchor.h / 2}
                              x2={cluster.x + cluster.w / 2} y2={cluster.y + cluster.h / 2}
                              strokeWidth={0.9 / minimapTransform.s} />
                            {stageMode === 'desktop' && layoutClusterFanItems(cluster).map((leaf, i) => (
                              <g key={i}>
                                <path d={leaf.stemPath} fill="none" strokeWidth={0.65 / minimapTransform.s} />
                                <rect x={leaf.x} y={leaf.y} width={leaf.w} height={leaf.h} rx="10" />
                              </g>
                            ))}
                          </g>
                        );
                      })}
                    </g>
                    {sceneData.anchors.map(a => (
                      <rect
                        key={`mm-${a.id}`}
                        x={a.x * minimapTransform.s + minimapTransform.ox}
                        y={a.y * minimapTransform.s + minimapTransform.oy}
                        width={Math.max(4, a.w * minimapTransform.s)}
                        height={Math.max(2, a.h * minimapTransform.s)}
                        rx="2"
                        fill={palette.gold}
                      />
                    ))}
                    {sceneData.clusters.map(c => (
                      <rect
                        key={`mmc-${c.id}`}
                        x={c.x * minimapTransform.s + minimapTransform.ox}
                        y={c.y * minimapTransform.s + minimapTransform.oy}
                        width={Math.max(4, c.w * minimapTransform.s)}
                        height={Math.max(2, c.h * minimapTransform.s)}
                        rx="2"
                        fill={toneColor(c.tone, palette)}
                        opacity={c.admittedCount > 0 ? 0.75 : 0.25}
                      />
                    ))}
                  </>
                ) : tribesScene ? (
                  <>
                    {!isCompactStage && !tribesScene.landscapeLayout && (
                      <ellipse
                        cx={tribesScene.jacobCenter.cx * minimapTransform.s + minimapTransform.ox}
                        cy={tribesScene.jacobCenter.cy * minimapTransform.s + minimapTransform.oy}
                        rx={tribesScene.radiusX * minimapTransform.s}
                        ry={tribesScene.radiusY * minimapTransform.s}
                        fill="none"
                        stroke={palette.gold}
                        strokeWidth="1"
                        opacity="0.55"
                      />
                    )}
                    <circle
                      cx={tribesScene.jacobCenter.cx * minimapTransform.s + minimapTransform.ox}
                      cy={tribesScene.jacobCenter.cy * minimapTransform.s + minimapTransform.oy}
                      r={Math.max(5, tribesScene.jacobCenter.r * minimapTransform.s)}
                      fill={palette.gold}
                    />
                    {tribesScene.sons.map(son => (
                      <rect
                        key={`mmt-${son.id}`}
                        x={son.x * minimapTransform.s + minimapTransform.ox}
                        y={son.y * minimapTransform.s + minimapTransform.oy}
                        width={Math.max(4, son.w * minimapTransform.s)}
                        height={Math.max(3, son.h * minimapTransform.s)}
                        rx="1.5"
                        fill={son.messianic ? palette.messianic : son.priestly ? palette.priest : palette.patriarch}
                      />
                    ))}
                    {!isCompactStage && !tribesScene.landscapeLayout && (
                      <>
                        <rect
                          x={392 * minimapTransform.s + minimapTransform.ox}
                          y={-240 * minimapTransform.s + minimapTransform.oy}
                          width={246 * minimapTransform.s}
                          height={184 * minimapTransform.s}
                          rx="2"
                          fill={palette.priest}
                          opacity="0.45"
                        />
                        <rect
                          x={392 * minimapTransform.s + minimapTransform.ox}
                          y={-26 * minimapTransform.s + minimapTransform.oy}
                          width={246 * minimapTransform.s}
                          height={196 * minimapTransform.s}
                          rx="2"
                          fill={palette.messianic}
                          opacity="0.45"
                        />
                      </>
                    )}
                  </>
                ) : abrahamScene ? (
                  <>
                    <g transform={`translate(${minimapTransform.ox} ${minimapTransform.oy}) scale(${minimapTransform.s})`}
                      stroke={palette.goldLo} strokeWidth={0.8 / minimapTransform.s} opacity="0.65" fill="none">
                      {[...abrahamScene.spousePairs, ...abrahamScene.parentEdges].map(edge =>
                        <path key={edge.id} d={edge.path} />)}
                    </g>
                    {abrahamScene.maternalGroups.map(grp => (
                      <rect
                        key={`mmg-${grp.id}`}
                        x={grp.x * minimapTransform.s + minimapTransform.ox}
                        y={grp.y * minimapTransform.s + minimapTransform.oy}
                        width={Math.max(4, grp.w * minimapTransform.s)}
                        height={Math.max(3, grp.h * minimapTransform.s)}
                        rx="2"
                        fill={toneColor(grp.toneColorKey, palette)}
                        opacity="0.24"
                      />
                    ))}
                    {abrahamScene.placements.map(item => (
                      <rect
                        key={`mma-${item.person.id}`}
                        x={item.x * minimapTransform.s + minimapTransform.ox}
                        y={item.y * minimapTransform.s + minimapTransform.oy}
                        width={Math.max(3, item.w * minimapTransform.s)}
                        height={Math.max(2, item.h * minimapTransform.s)}
                        rx="1.5"
                        fill={item.person.gender === 'f' ? palette.cainite : palette.gold}
                      />
                    ))}
                  </>
                ) : branchScene ? (
                  <>
                    <g transform={`translate(${minimapTransform.ox} ${minimapTransform.oy}) scale(${minimapTransform.s})`}
                      stroke={palette.goldLo} strokeWidth={0.8 / minimapTransform.s} opacity="0.65" fill="none">
                      {branchScene.edges.map(edge => <path key={`${edge.fromId}-${edge.toId}`} d={edge.path} />)}
                    </g>
                    {branchScene.cards.map((c, idx) => (
                      <rect
                        key={`mmb-${c.person.id}-${idx}`}
                        x={c.x * minimapTransform.s + minimapTransform.ox}
                        y={c.y * minimapTransform.s + minimapTransform.oy}
                        width={Math.max(3, c.w * minimapTransform.s)}
                        height={Math.max(2, c.h * minimapTransform.s)}
                        rx="1.5"
                        fill={toneColor(branchScene.cluster.tone, palette)}
                      />
                    ))}
                  </>
                ) : null}
                <polygon
                  ref={mapWindow}
                  points={view.mapWindow(camera, stageSize, minimapTransform)}
                  data-g09-map-window=""
                  fill={palette.gold}
                  fillOpacity="0.1"
                  stroke={palette.goldLo}
                  strokeWidth="1.6"
                />
              </svg>
              <div className="g09-zoom-row">
                <button type="button" className="g09-btn" onClick={() => zoomAtPoint(0.84)} aria-label="Отдалить">−</button>
                <span ref={zoomLabel}>{zoomPercent + '%'}</span>
                <button type="button" className="g09-btn" onClick={() => zoomAtPoint(1.18)} aria-label="Приблизить">+</button>
                <button type="button" className="g09-btn g09-btn--icon" onClick={fitCurrentScene} aria-label="Вместить" title="Вместить">
                  <FitViewIcon />
                </button>
              </div>
            </div>

            {!isCompactStage && stepper}
            {angles}

            {/* Search */}
            <div className="g09-nav-block">
              <label htmlFor="g09-spatial-search" className="g09-nav-label">Поиск персоны</label>
              <input
                id="g09-spatial-search"
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={Boolean(query.trim())}
                aria-controls={query.trim() ? searchListId : undefined}
                aria-activedescendant={activeSearchOptionId}
                value={query}
                onChange={e => {
                  setQuery(e.target.value);
                  setSearchCursor(-1);
                }}
                onKeyDown={e => {
                  if (e.key === 'ArrowDown' && visibleSearchResults.length > 0) {
                    e.preventDefault();
                    setSearchCursor(curr => (curr + 1) % visibleSearchResults.length);
                  } else if (e.key === 'ArrowUp' && visibleSearchResults.length > 0) {
                    e.preventDefault();
                    setSearchCursor(curr => (curr <= 0 ? visibleSearchResults.length - 1 : curr - 1));
                  } else if (e.key === 'Escape' && query.trim()) {
                    e.preventDefault();
                    setQuery('');
                    setSearchCursor(-1);
                  } else if (e.key === 'Enter') {
                    const chosen =
                      searchCursor >= 0 && visibleSearchResults[searchCursor]
                        ? visibleSearchResults[searchCursor].person
                        : autoMatch;
                    if (chosen) {
                      e.preventDefault();
                      handleChooseSearchPerson(chosen);
                    }
                  }
                }}
                placeholder="Авраам, Иуда, Давид…"
              />
              {query.trim() && (
                <ul ref={searchListRef} id={searchListId} className="g09-search-list" role="listbox" aria-label="Результаты поиска">
                  {visibleSearchResults.map((r, idx) => (
                    <li
                      key={r.person.id}
                      id={`g09-search-opt-${r.person.id}`}
                      role="option"
                      aria-selected={idx === searchCursor}
                    >
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => handleChooseSearchPerson(r.person)}
                        aria-label={genealogySearchOptionLabel(r.person)}
                      >
                        <strong>{r.person.name.ru}</strong>
                        <small>{genealogySearchOptionContext(r.person)}</small>
                      </button>
                    </li>
                  ))}
                  {visibleSearchResults.length === 0 && <li className="g09-search-none">Ничего не найдено</li>}
                </ul>
              )}
            </div>

            {/* Filters */}
            <div className="g09-nav-block">
              <span className="g09-nav-label">Линия</span>
              <div className="g09-chip-row">
                {(['all', 'messianic', 'cainite', 'neutral'] as LineageFilter[]).map(f => (
                  <button
                    key={f}
                    type="button"
                    className={`g09-chip${showLineage === f ? ' is-active' : ''}`}
                    onClick={() => onChangeLineage(f)}
                    aria-pressed={showLineage === f}
                  >
                    {f === 'all' ? 'Все' : f === 'messianic' ? 'Мессианская' : f === 'cainite' ? 'Каинова' : 'Прочие'}
                  </button>
                ))}
                <button
                  type="button"
                  className={`g09-chip${showGolden ? ' is-active' : ''}`}
                  onClick={onToggleGolden}
                  aria-pressed={showGolden}
                >
                  <SparkStarIcon /> Нить
                </button>
              </div>
            </div>

            {/* Quick Views & Outside-Cluster Discovery */}
            <div className="g09-nav-block">
              <span className="g09-nav-label">Быстрые переходы</span>
              <div className="g09-quick-links">
                <button type="button" className="g09-quick-btn" onClick={handleResetOverview}>
                  <span>Всё древо</span>
                  <small>→</small>
                </button>
                {['tribes-12', 'abraham-descendants', 'house-of-david', 'matthew-1', 'luke-3'].map(cid => {
                  const c = sceneData.clusters.find(item => item.id === cid);
                  if (!c) return null;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`g09-quick-btn${nav.clusterId === c.id ? ' is-active' : ''}`}
                      onClick={() => handleEnterCluster(c)}
                      data-g09-quick-cluster={c.id}
                    >
                      <span>{c.label}</span>
                      <small>{c.admittedCount}</small>
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="g09-quick-btn"
                  onClick={() => setShowOutsideList(v => !v)}
                  aria-expanded={showOutsideList}
                  data-g09-outside-toggle
                >
                  <span>Вне тематических групп</span>
                  <small>{sceneData.outsidePersons.length}</small>
                </button>
                {showOutsideList && (
                  <ul className="g09-outside-list" aria-label="Персоны вне тематических групп">
                    {sceneData.outsidePersons.map(p => (
                      <li key={p.id}>
                        <button type="button" onClick={() => handleOpenPerson(p)}>
                          {p.name.ru}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="g09-draft-footnote" data-g09-unpopulated-footnote>
              <strong>Разделы в работе</strong>{' '}
              {UNPOPULATED_DRAFT_CLUSTERS.map(item => `${item.label} (${item.ref})`).join(' · ')}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
