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
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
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
  ChristAureole,
  FitViewIcon,
  SparkStarIcon,
  SpatialIcon,
  getSpatialPalette,
  type SpatialPalette,
} from './spatialIcons';
import {
  SPATIAL_ERAS,
  UNPOPULATED_DRAFT_CLUSTERS,
  buildAbrahamFamilyScene,
  buildClusterBranchScene,
  buildTribes12Scene,
  createInitialSpatialState,
  getClusterFanMembers,
  popSpatialBack,
  pushClusterNav,
  pushPersonNav,
  resolveSpatialScene,
  type ResolvedSpatialCluster,
  type SpatialCamera,
  type SpatialLineTone,
  type SpatialNavState,
  type SpatialStageMode,
} from './spatialScene';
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
  onSelectPerson: (person: Person | null, focusId?: string | null) => void;
  onInspectRelation: (relation: RuntimeGenealogyRelation) => void;
  onOpenSplit: () => void;
  onStartTour: () => void;
  onExitSpatial: () => void;
}

const MIN_CAMERA_ZOOM = 0.28;
const MAX_CAMERA_ZOOM = 2.6;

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
  const leafW = 164;
  const leafH = 66;
  const pitch = 72;
  const startTop = cy - ((totalSlots - 1) * pitch) / 2 - leafH / 2;
  const items: FanLeafItem[] = [];

  const pushItem = (
    idx: number,
    entry: { kind: 'person' | 'more'; person?: Person; remainingCount?: number },
  ) => {
    const lx = dir === -1 ? edgeX - 22 - leafW : edgeX + 22;
    const ly = startTop + idx * pitch;
    const anchorX = dir === -1 ? lx + leafW : lx;
    const anchorY = ly + leafH / 2;
    const startY = cy + (idx - (totalSlots - 1) / 2) * 12;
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

  const [nav, setNav] = useState<SpatialNavState>(createInitialSpatialState);
  const [leftOpen, setLeftOpen] = useState(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 960 && window.innerHeight >= 520,
  );
  const [rightOpen, setRightOpen] = useState(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 960 && window.innerHeight >= 520,
  );
  const [showOutsideList, setShowOutsideList] = useState(false);

  // Search state synced neatly inside the navigator
  const [query, setQuery] = useState('');
  const searchResults = useMemo(() => searchGenealogyPeople(persons, query), [persons, query]);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const topbarRef = useRef<HTMLElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 920, height: 680 });
  const [camera, setCamera] = useState<SpatialCamera>({ x: 460, y: 60, zoom: 0.56 });
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  // Responsive collapse on narrow screens / short landscape + sync topbar height CSS var
  useEffect(() => {
    const el = stageRef.current;
    const tb = topbarRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
      if (tb) {
        const appRoot = el.closest<HTMLElement>('.genealogy-app');
        if (appRoot) {
          appRoot.style.setProperty('--g09-topbar-h', `${Math.ceil(tb.getBoundingClientRect().height)}px`);
        }
      }
      if (typeof window !== 'undefined' && (window.innerWidth < 960 || window.innerHeight < 520)) {
        setLeftOpen(false);
        setRightOpen(false);
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    if (tb) ro.observe(tb);
    return () => ro.disconnect();
  }, []);

  const stageMode: SpatialStageMode =
    stageSize.width < 680
      ? 'portrait'
      : stageSize.height < 480
        ? 'landscape'
        : 'desktop';
  const isCompactStage = stageMode === 'portrait';
  const isLandscapeStage = stageMode === 'landscape';

  const sceneData = useMemo(
    () => resolveSpatialScene(persons, showLineage, stageMode),
    [persons, showLineage, stageMode],
  );
  const legalFinalRelation = useMemo(
    () => relations.find(r => r.kind === 'legal-parent' && r.from === 'joseph_nt' && r.to === 'jesus') ?? null,
    [relations],
  );
  const activeCluster: ResolvedSpatialCluster | null = useMemo(
    () => (nav.clusterId ? sceneData.clusters.find(c => c.id === nav.clusterId) ?? null : null),
    [nav.clusterId, sceneData.clusters],
  );

  const tribesScene = useMemo(
    () => (activeCluster?.l1Kind === 'tribes-12' ? buildTribes12Scene(persons, relations, isCompactStage) : null),
    [activeCluster, persons, relations, isCompactStage],
  );
  const abrahamScene = useMemo(
    () => (activeCluster?.l1Kind === 'abraham-family' ? buildAbrahamFamilyScene(persons, relations, isCompactStage) : null),
    [activeCluster, persons, relations, isCompactStage],
  );
  const branchScene = useMemo(
    () =>
      activeCluster && activeCluster.l1Kind !== 'tribes-12' && activeCluster.l1Kind !== 'abraham-family'
        ? buildClusterBranchScene(activeCluster, persons)
        : null,
    [activeCluster, persons],
  );

  const focusIds = useMemo(() => {
    const target = activeId ?? nav.activePersonId;
    return target ? computeFocusLineage(persons, target) : null;
  }, [activeId, nav.activePersonId, persons]);

  // Compute scene world bounding box for Fit & Minimap
  const sceneBounds = useMemo(() => {
    if (nav.level !== 'l0' && activeCluster) {
      if (tribesScene) {
        return isCompactStage
          ? { minX: -200, minY: -490, maxX: 200, maxY: 475 }
          : { minX: -540, minY: -440, maxX: 800, maxY: 440 };
      }
      if (abrahamScene) {
        return abrahamScene.bounds;
      }
      if (branchScene && branchScene.cards.length > 0) {
        const minX = Math.min(...branchScene.cards.map(c => c.x)) - 60;
        const maxX = Math.max(...branchScene.cards.map(c => c.x + c.w)) + 60;
        const minY = Math.min(...branchScene.cards.map(c => c.y)) - 80;
        const maxY = Math.max(...branchScene.cards.map(c => c.y + c.h)) + 60;
        return { minX, minY, maxX, maxY };
      }
    }
    return sceneData.bounds;
  }, [nav.level, activeCluster, tribesScene, abrahamScene, branchScene, isCompactStage, sceneData.bounds]);

  const computeSceneCamera = useCallback(() => {
    const l0FitMode: SpatialStageMode | 'fit' =
      nav.level === 'l0'
        ? stageMode
        : isCompactStage && (tribesScene || abrahamScene)
          ? 'portrait'
          : 'fit';
    const topPad = stageMode === 'desktop' ? 34 : 18;
    const bottomPad = stageMode === 'desktop' ? 74 : 18;
    return fitBoundsToViewport(sceneBounds, stageSize.width, stageSize.height, topPad, bottomPad, l0FitMode);
  }, [sceneBounds, stageSize.width, stageSize.height, stageMode, nav.level, isCompactStage, tribesScene, abrahamScene]);

  const fitCurrentScene = useCallback(() => {
    setCamera(computeSceneCamera());
  }, [computeSceneCamera]);

  // Auto-fit when entering L0 or switching L1 cluster (unless Back restored a saved camera)
  const skipNextAutoFitRef = useRef(false);
  const lastClusterOpenerRef = useRef<string | null>(null);
  const pendingFocusRef = useRef<string | null>(null);
  useEffect(() => {
    if (skipNextAutoFitRef.current) {
      skipNextAutoFitRef.current = false;
      return;
    }
    if (nav.level === 'l0' || nav.level === 'l1') {
      setCamera(computeSceneCamera());
    }
  }, [nav.level, nav.clusterId, computeSceneCamera]);

  useLayoutEffect(() => {
    const selector = pendingFocusRef.current;
    if (!selector) return;
    const root = stageRef.current?.closest('.g09-spatial');
    const target = root?.querySelector<HTMLElement | SVGElement>(selector);
    if (target) {
      target.focus({ preventScroll: true });
      pendingFocusRef.current = null;
    }
  }, [nav.level, nav.clusterId, camera.x, camera.y]);

  // Actions
  const handleEnterCluster = useCallback(
    (cluster: ResolvedSpatialCluster, openerSelector?: string) => {
      if (cluster.admittedCount === 0) return;
      lastClusterOpenerRef.current = openerSelector ?? `[data-g09-cluster-node="${cluster.id}"]`;
      pendingFocusRef.current = '[data-g09-back]';
      onSelectPerson(null, null);
      if (stageMode !== 'desktop') {
        setLeftOpen(false);
        setRightOpen(false);
      }
      setNav(curr => pushClusterNav(curr, cluster.id, cameraRef.current));
    },
    [onSelectPerson, stageMode],
  );

  const handleOpenPerson = useCallback(
    (person: Person) => {
      setNav(curr => pushPersonNav(curr, person.id, cameraRef.current));
      onSelectPerson(person, person.id);
    },
    [onSelectPerson],
  );

  const handleBack = useCallback(() => {
    if (nav.history.length === 0) {
      onSelectPerson(null, null);
      setNav(createInitialSpatialState());
      return;
    }
    const { next, restoredCamera } = popSpatialBack(nav);
    skipNextAutoFitRef.current = Boolean(restoredCamera);
    pendingFocusRef.current =
      next.level === 'l0'
        ? lastClusterOpenerRef.current ?? '[data-g09-anchor="adam"]'
        : '[data-g09-back]';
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
    setNav(createInitialSpatialState());
    setCamera(
      fitBoundsToViewport(
        sceneData.bounds,
        stageSize.width,
        stageSize.height,
        stageMode === 'desktop' ? 34 : 18,
        stageMode === 'desktop' ? 74 : 18,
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
      if (stageMode !== 'desktop') {
        setLeftOpen(false);
        setRightOpen(false);
      }
      // If person belongs to tribes-12 and we are on L0, focus them cleanly
      handleOpenPerson(person);
      const anchor = sceneData.anchors.find(a => a.id === person.id);
      if (nav.level === 'l0' && anchor) {
        const z = 0.88;
        setCamera({
          x: stageSize.width / 2 - (anchor.x + anchor.w / 2) * z,
          y: stageSize.height / 2 - (anchor.y + anchor.h / 2) * z,
          zoom: z,
        });
      }
    },
    [handleOpenPerson, sceneData.anchors, nav.level, stageSize.width, stageSize.height, stageMode],
  );

  // Sync external close of DetailPanel with our nav stack when in L2
  useEffect(() => {
    if (!selected && nav.level === 'l2') {
      const { next, restoredCamera } = popSpatialBack(nav);
      skipNextAutoFitRef.current = Boolean(restoredCamera);
      setNav(next);
      if (restoredCamera) setCamera(restoredCamera);
    }
  }, [selected, nav]);

  // Pointer pan & wheel zoom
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
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as Element | null)?.closest?.('[data-spatial-hit]')) return;
    dragRef.current?.cleanup?.();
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
      setCamera(curr => ({ ...curr, x: dragState.camX + dx, y: dragState.camY + dy }));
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
  }, []);

  const handlePointerMove = useCallback((e: ReactPointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) d.moved = true;
    setCamera(curr => ({ ...curr, x: d.camX + dx, y: d.camY + dy }));
  }, []);

  const handlePointerUp = useCallback((e: ReactPointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }
    }
    d.cleanup?.();
    dragRef.current = null;
  }, []);

  const zoomAtPoint = useCallback((factor: number, clientX?: number, clientY?: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    const px = clientX !== undefined && rect ? clientX - rect.left : stageSize.width / 2;
    const py = clientY !== undefined && rect ? clientY - rect.top : stageSize.height / 2;
    setCamera(curr => {
      const nextZoom = Math.max(MIN_CAMERA_ZOOM, Math.min(MAX_CAMERA_ZOOM, curr.zoom * factor));
      const scale = nextZoom / curr.zoom;
      return {
        zoom: nextZoom,
        x: px - (px - curr.x) * scale,
        y: py - (py - curr.y) * scale,
      };
    });
  }, [stageSize.width, stageSize.height]);

  const handleWheel = useCallback(
    (e: ReactWheelEvent<SVGSVGElement>) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      zoomAtPoint(factor, e.clientX, e.clientY);
    },
    [zoomAtPoint],
  );

  // Minimap viewport box calculation
  const minimapTransform = useMemo(() => {
    const mw = 196;
    const mh = 128;
    const bw = Math.max(1, sceneBounds.maxX - sceneBounds.minX);
    const bh = Math.max(1, sceneBounds.maxY - sceneBounds.minY);
    const s = Math.min((mw - 16) / bw, (mh - 16) / bh);
    const ox = (mw - bw * s) / 2 - sceneBounds.minX * s;
    const oy = (mh - bh * s) / 2 - sceneBounds.minY * s;

    const worldLeft = (0 - camera.x) / camera.zoom;
    const worldTop = (0 - camera.y) / camera.zoom;
    const worldW = stageSize.width / camera.zoom;
    const worldH = stageSize.height / camera.zoom;
    return {
      mw,
      mh,
      s,
      ox,
      oy,
      vx: worldLeft * s + ox,
      vy: worldTop * s + oy,
      vw: worldW * s,
      vh: worldH * s,
    };
  }, [sceneBounds, camera, stageSize.width, stageSize.height]);

  const handleMinimapClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width) * minimapTransform.mw;
      const my = ((e.clientY - rect.top) / rect.height) * minimapTransform.mh;
      const wx = (mx - minimapTransform.ox) / minimapTransform.s;
      const wy = (my - minimapTransform.oy) / minimapTransform.s;
      setCamera(curr => ({
        ...curr,
        x: stageSize.width / 2 - wx * curr.zoom,
        y: stageSize.height / 2 - wy * curr.zoom,
      }));
    },
    [minimapTransform, stageSize.width, stageSize.height],
  );

  // Check if auto-search matches
  const autoMatch = useMemo(() => automaticGenealogySearchResult(searchResults, query), [searchResults, query]);

  const zoomPercent = Math.round(camera.zoom * 100);
  const currentTitle =
    nav.level === 'l0'
      ? 'От Адама до Иисуса Христа'
      : activeCluster
        ? activeCluster.label
        : 'Библейский атлас родословий';
  const currentSubtitle =
    nav.level === 'l0'
      ? 'Библейский атлас родословий · Обзорный масштаб L0'
      : activeCluster
        ? `${activeCluster.subtitle} · ${activeCluster.admittedCount} в срезе`
        : '';

  return (
    <div
      className="g09-spatial"
      data-g09-spatial
      data-g09-level={nav.level}
      data-g09-stage-mode={stageMode}
      data-g09-cluster={nav.clusterId ?? undefined}
    >
      {/* ── Top Editorial Header ── */}
      <header ref={topbarRef} className="g09-topbar" aria-label="Навигация пространственного атласа">
        <div className="g09-topbar__brand">
          <div className="g09-topbar__medallion" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M12 21v-6.4" />
              <path d="M9.2 15c-2.3 0-4-1.6-4-3.7 0-1.4.8-2.6 2-3.2-.1-.3-.1-.5-.1-.8 0-1.9 1.5-3.4 3.4-3.4 1.2 0 2.3.6 2.9 1.6.5-.3 1.1-.5 1.7-.5 1.9 0 3.4 1.5 3.4 3.4 0 .3 0 .5-.1.8 1.1.5 1.9 1.7 1.9 3.1 0 2.1-1.7 3.7-4 3.7z" />
            </svg>
          </div>
          <div className="g09-topbar__titles">
            <strong>{currentTitle}</strong>
            <span>{currentSubtitle}</span>
          </div>
        </div>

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
            {nav.level === 'l0' ? 'Обзор L0 · ключевые узлы' : nav.level === 'l1' ? 'Ветвь L1 · раскрытая группа' : 'Персона L2 · детали'}
          </span>
        </nav>

        <div className="g09-topbar__actions">
          {nav.level === 'l0' && (
            <button type="button" className="g09-btn" onClick={handleJumpToJesus} data-g09-jump-jesus>
              К Христу →
            </button>
          )}
          <button type="button" className="g09-btn" onClick={() => setLeftOpen(v => !v)} aria-expanded={leftOpen} data-g09-era-toggle>
            Эпохи
          </button>
          <button type="button" className="g09-btn" onClick={() => setRightOpen(v => !v)} aria-expanded={rightOpen} data-g09-nav-toggle>
            Навигатор
          </button>
          <button type="button" className="g09-btn" onClick={onOpenSplit}>
            Мф / Лк
          </button>
          <button type="button" className="g09-btn" onClick={onStartTour}>
            Тур
          </button>
          <button type="button" className="g09-btn" onClick={onExitSpatial} data-g09-exit-spatial>
            Классический граф
          </button>
        </div>
      </header>

      {/* ── Main 3-Column Spatial Workspace ── */}
      <div className="g09-workspace">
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
        <div ref={stageRef} className="g09-stage" data-g09-stage>
          <svg
            className="g09-svg"
            viewBox={`0 0 ${stageSize.width} ${stageSize.height}`}
            role="group"
            aria-roledescription="интерактивный атлас"
            aria-label={currentTitle}
            data-g09-camera-x={Math.round(camera.x)}
            data-g09-camera-y={Math.round(camera.y)}
            data-g09-camera-zoom={camera.zoom.toFixed(3)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
          >
            <defs>
              <radialGradient id="g09-paper-grad" cx="50%" cy="22%" r="78%">
                <stop offset="0%" stopColor={palette.paper0} />
                <stop offset="62%" stopColor={palette.paper1} />
                <stop offset="100%" stopColor={palette.paperEdge} />
              </radialGradient>
              <linearGradient id="g09-gold-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={palette.goldHi} />
                <stop offset="50%" stopColor={palette.gold} />
                <stop offset="100%" stopColor={palette.goldLo} />
              </linearGradient>
              <linearGradient id="g09-card-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={palette.cardTop} />
                <stop offset="100%" stopColor={palette.cardBot} />
              </linearGradient>
              <linearGradient id="g09-mega-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={palette.megaTop} />
                <stop offset="100%" stopColor={palette.megaBot} />
              </linearGradient>
              <radialGradient id="g09-christ-bloom" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={palette.goldGlow} stopOpacity="0.55" />
                <stop offset="40%" stopColor={palette.goldHi} stopOpacity="0.22" />
                <stop offset="100%" stopColor={palette.goldHi} stopOpacity="0" />
              </radialGradient>
              <linearGradient id="g09-christ-ray" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={palette.goldHi} stopOpacity="0.82" />
                <stop offset="100%" stopColor={palette.goldGlow} stopOpacity="0" />
              </linearGradient>
              <filter id="g09-card-shadow" x="-25%" y="-25%" width="150%" height="165%">
                <feDropShadow dx="0" dy="2.5" stdDeviation="4" floodColor={dark ? '#000000' : '#4a3616'} floodOpacity={dark ? '0.45' : '0.18'} />
              </filter>
            </defs>

            <rect x="0" y="0" width={stageSize.width} height={stageSize.height} fill="url(#g09-paper-grad)" />

            <g transform={`translate(${camera.x.toFixed(2)}, ${camera.y.toFixed(2)}) scale(${camera.zoom.toFixed(4)})`}>
              {/* ── LEVEL 0: REF04 PANORAMIC ATLAS ── */}
              {nav.level === 'l0' && (
                <g data-g09-scene="l0">
                  {/* Decorative Messianic Aureole behind all interactive elements (pointer-transparent) */}
                  {sceneData.anchors
                    .filter(a => a.messiah)
                    .map(anchor => (
                      <ChristAureole
                        key={`aureole-${anchor.id}`}
                        cx={anchor.x + anchor.w / 2}
                        cy={anchor.y + anchor.h / 2}
                        radius={isCompactStage || isLandscapeStage ? 76 : 122}
                        palette={palette}
                        dark={dark}
                      />
                    ))}

                  {/* Non-legal Messianic Spine Segments (direct / multi-gen) */}
                  <g opacity={showGolden ? 1 : 0.35}>
                    {sceneData.segments
                      .filter(seg => seg.kind !== 'legal-final')
                      .map(seg => {
                        const from = sceneData.anchors.find(a => a.id === seg.fromId);
                        const to = sceneData.anchors.find(a => a.id === seg.toId);
                        if (!from || !to) return null;
                        const isMultiGen = seg.kind === 'multi-gen';
                        const spineX = isCompactStage ? -128 : 0;
                        const x1 = isLandscapeStage ? from.x + from.w : spineX;
                        const y1 = isLandscapeStage ? from.y + from.h / 2 : from.y + from.h;
                        const x2 = isLandscapeStage ? to.x : spineX;
                        const y2 = isLandscapeStage ? to.y + to.h / 2 : to.y;
                        const midX = (x1 + x2) / 2;
                        const midY = (y1 + y2) / 2;
                        const labelX = isLandscapeStage ? midX : isCompactStage ? -34 : 0;
                        const labelY = isLandscapeStage ? midY : isCompactStage ? to.y - 16 : midY;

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
                              strokeWidth={isMultiGen ? '4.2' : '5.5'}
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
                            {seg.note && !isLandscapeStage && (
                              <g transform={`translate(${labelX}, ${labelY})`}>
                                <rect
                                  x="-50"
                                  y="-10"
                                  width="100"
                                  height="20"
                                  rx="10"
                                  fill={palette.cardTop}
                                  stroke={palette.gold}
                                  strokeWidth="1"
                                />
                                <text
                                  x="0"
                                  y="3.5"
                                  textAnchor="middle"
                                  fill={palette.inkSoft}
                                  fontSize="9.8"
                                  fontWeight="600"
                                >
                                  {seg.note}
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
                        ? -128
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
                              ? `${cluster.label}: вне текущего 154-среза`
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
                            rx={cluster.h / 2}
                            fill="url(#g09-mega-grad)"
                            stroke={empty ? palette.inkFaint : color}
                            strokeWidth={empty ? '1.3' : '1.9'}
                            strokeDasharray={empty ? '6 4' : undefined}
                            filter={empty ? undefined : 'url(#g09-card-shadow)'}
                          />
                          <circle
                            cx={cluster.x + (compactLabel ? 25 : 32)}
                            cy={cluster.y + cluster.h / 2}
                            r={compactLabel ? '14' : '18'}
                            fill={palette.paper0}
                            stroke={empty ? palette.inkFaint : color}
                            strokeWidth="1.2"
                          />
                          <SpatialIcon
                            id={cluster.icon}
                            x={cluster.x + (compactLabel ? 16 : 21)}
                            y={cluster.y + cluster.h / 2 - (compactLabel ? 9 : 11)}
                            size={compactLabel ? 18 : 22}
                            color={empty ? palette.inkFaint : color}
                          />
                          <text
                            x={cluster.x + (compactLabel ? 46 : 60)}
                            y={cluster.y + (compactLabel ? 22 : 30)}
                            fill={palette.ink}
                            fontSize={compactLabel ? '11.5' : '13.5'}
                            fontWeight="700"
                          >
                            {compactSvgLabel(cluster.label, isLandscapeStage ? 18 : isCompactStage ? 22 : 24)}
                          </text>
                          <text
                            x={cluster.x + (compactLabel ? 46 : 60)}
                            y={cluster.y + (compactLabel ? 38 : 49)}
                            fill={empty ? palette.inkFaint : palette.inkSoft}
                            fontSize={compactLabel ? '9.8' : '10.8'}
                          >
                            {empty ? 'вне 154-среза' : `• ${cluster.admittedCount} в срезе · открыть`}
                          </text>
                        </g>

                        {/* Real Admitted Person Leaves + Honest +N Remainder (Desktop L0) */}
                        {fanItems.map((item, idx) => {
                          if (item.kind === 'person' && item.person) {
                            const leafPerson = item.person;
                            return (
                              <g
                                key={`fan-${cluster.id}-${leafPerson.id}`}
                                className="g09-node g09-node--interactive"
                                data-spatial-hit="true"
                                data-g09-fan-person={leafPerson.id}
                                role="button"
                                tabIndex={0}
                                aria-label={`${leafPerson.name.ru}: открыть сведения (${cluster.label})`}
                                onClick={() => handleOpenPerson(leafPerson)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleOpenPerson(leafPerson);
                                  }
                                }}
                              >
                                <rect
                                  data-g09-fan-leaf-rect={leafPerson.id}
                                  x={item.x}
                                  y={item.y}
                                  width={item.w}
                                  height={item.h}
                                  rx="14"
                                  fill={palette.cardTop}
                                  stroke={color}
                                  strokeWidth="1.35"
                                />
                                <text
                                  x={item.x + item.w / 2}
                                  y={item.y + 30}
                                  textAnchor="middle"
                                  fill={palette.ink}
                                  fontSize="13.5"
                                  fontWeight="700"
                                >
                                  {compactSvgLabel(leafPerson.name.ru, 18)}
                                </text>
                                {leafPerson.ref && (
                                  <text
                                    x={item.x + item.w / 2}
                                    y={item.y + 50}
                                    textAnchor="middle"
                                    fill={palette.inkSoft}
                                    fontSize="10.5"
                                  >
                                    {compactSvgLabel(leafPerson.ref, 20)}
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
                              onClick={() => handleEnterCluster(cluster)}
                              onKeyDown={e => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleEnterCluster(cluster);
                                }
                              }}
                            >
                              <rect
                                data-g09-fan-more-rect={cluster.id}
                                x={item.x}
                                y={item.y}
                                width={item.w}
                                height={item.h}
                                rx="14"
                                fill={palette.paper0}
                                stroke={color}
                                strokeWidth="1.25"
                                strokeDasharray="4 3"
                              />
                              <text
                                x={item.x + item.w / 2}
                                y={item.y + 38}
                                textAnchor="middle"
                                fill={color}
                                fontSize="12.5"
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
                    return (
                      <g key={anchor.id} opacity={dimmed ? 0.25 : 1}>
                        <g
                          className="g09-node g09-node--interactive"
                          data-spatial-hit="true"
                          data-g09-anchor={anchor.id}
                          role="button"
                          tabIndex={0}
                          aria-label={`${anchor.label} (${anchor.ref}) — ${isJacob ? 'открыть 12 колен или сведения' : 'открыть сведения'}`}
                          onClick={() => {
                            if (isJacob && tribesCluster) {
                              handleEnterCluster(tribesCluster, '[data-g09-anchor="jacob"]');
                            } else if (anchor.person) {
                              handleOpenPerson(anchor.person);
                            }
                          }}
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              if (isJacob && tribesCluster) handleEnterCluster(tribesCluster, '[data-g09-anchor="jacob"]');
                              else if (anchor.person) handleOpenPerson(anchor.person);
                            }
                          }}
                        >
                          <rect
                            x={anchor.x}
                            y={anchor.y}
                            width={anchor.w}
                            height={anchor.h}
                            rx={anchor.h / 2}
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
                            y={anchor.y + (anchor.subtitle ? (compactAnchor && !anchor.messiah ? 20 : 23) : (compactAnchor && !anchor.messiah ? 24 : 29))}
                            fill={palette.ink}
                            fontSize={anchor.messiah ? (compactAnchor ? '14' : '16') : (compactAnchor ? '13.5' : '15')}
                            fontWeight="700"
                          >
                            {anchor.label}
                          </text>
                          {anchor.subtitle && (
                            <text
                              x={anchor.x + (compactAnchor ? 46 : 56)}
                              y={anchor.y + (compactAnchor && !anchor.messiah ? 37 : 42)}
                              fill={palette.goldLo}
                              fontSize={compactAnchor ? '10.5' : '11.5'}
                              fontStyle="italic"
                            >
                              {anchor.subtitle}
                            </text>
                          )}
                          <text
                            x={anchor.x + (compactAnchor ? 46 : 56)}
                            y={anchor.y + (anchor.subtitle ? (compactAnchor && !anchor.messiah ? 53 : 61) : (compactAnchor && !anchor.messiah ? 43 : 49))}
                            fill={palette.inkSoft}
                            fontSize={compactAnchor ? '9.8' : '10.5'}
                          >
                            {anchor.ref}
                          </text>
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
                      const spineX = isCompactStage ? -128 : 0;
                      const x1 = isLandscapeStage ? from.x + from.w : spineX;
                      const y1 = isLandscapeStage ? from.y + from.h / 2 : from.y + from.h;
                      const x2 = isLandscapeStage ? to.x : spineX;
                      const y2 = isLandscapeStage ? to.y + to.h / 2 : to.y;
                      const labelX = isLandscapeStage ? (x1 + x2) / 2 : isCompactStage ? -34 : 0;
                      const labelY = isLandscapeStage ? (y1 + y2) / 2 : isCompactStage ? to.y - 16 : (y1 + y2) / 2;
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
                                y="-12"
                                width="152"
                                height="24"
                                rx="12"
                                fill={palette.cardTop}
                                stroke={palette.matthew}
                                strokeWidth="1.4"
                              />
                              <text
                                x="0"
                                y="4"
                                textAnchor="middle"
                                fill={palette.matthew}
                                fontSize="10"
                                fontWeight="700"
                              >
                                {seg.note}
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })}
                </g>
              )}

              {/* ── LEVEL 1: JACOB / 12 TRIBES RADIAL (REF06) ── */}
              {nav.level !== 'l0' && tribesScene && (
                <g data-g09-scene="l1-tribes-12">
                  {/* Subtle orbital ring on desktop */}
                  {!isCompactStage && (
                    <ellipse
                      cx="0"
                      cy="0"
                      rx={368}
                      ry={340}
                      fill="none"
                      stroke={palette.gold}
                      strokeWidth="1.2"
                      strokeDasharray="4 6"
                      opacity="0.35"
                    />
                  )}

                  {/* Radial Spokes from Jacob Medallion */}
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
                    const midX = (jx + son.cx) / 2;
                    const midY = (jy + son.cy) / 2;
                    return (
                      <g key={`spoke-${son.id}`}>
                        {isCompactStage ? (
                          <path
                            d={`M ${jx} ${jy + tribesScene.jacobCenter.r} C ${jx} ${jy + 140}, ${son.cx} ${son.y - 24}, ${son.cx} ${son.cy}`}
                            fill="none"
                            stroke={edgeColor}
                            strokeWidth={son.messianic || son.priestly ? '2.4' : '1.4'}
                            opacity={son.messianic || son.priestly ? 0.88 : 0.45}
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
                        {fatherRel && !isCompactStage && (
                          <circle
                            cx={midX}
                            cy={midY}
                            r="8"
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

                  {/* Priestly & Messianic Structured Callouts (REF06 Desktop + Compact Stacked) */}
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
                        <text
                          key={p.id}
                          x={-168 + (idx % 3) * 114}
                          y={268 + Math.floor(idx / 3) * 26}
                          fill={palette.ink}
                          fontSize="12"
                          fontWeight="600"
                          className="g09-node--interactive"
                          data-spatial-hit="true"
                          onClick={() => handleOpenPerson(p)}
                        >
                          • {p.name.ru}
                        </text>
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
                        <text
                          key={p.id}
                          x={-168 + (idx % 3) * 114}
                          y={392 + Math.floor(idx / 3) * 26}
                          fill={p.role === 'messiah' ? palette.goldLo : palette.ink}
                          fontSize="12"
                          fontWeight={p.role === 'messiah' ? '700' : '600'}
                          className="g09-node--interactive"
                          data-spatial-hit="true"
                          onClick={() => handleOpenPerson(p)}
                        >
                          {idx > 0 ? '→ ' : ''}{p.name.ru}
                        </text>
                      ))}
                    </g>
                  ) : (
                    <>
                      {/* Levi Priestly Branch */}
                      <path
                        d="M 403 -170 C 448 -170, 464 -170, 502 -170"
                        fill="none"
                        stroke={palette.priest}
                        strokeWidth="2.4"
                      />
                      <g>
                        <rect
                          x="502"
                          y="-242"
                          width="266"
                          height="164"
                          rx="14"
                          fill="url(#g09-card-grad)"
                          stroke={palette.priest}
                          strokeWidth="1.8"
                          filter="url(#g09-card-shadow)"
                        />
                        <text x="520" y="-214" fill={palette.priest} fontSize="13.5" fontWeight="700">
                          Священническая линия
                        </text>
                        <text x="520" y="-196" fill={palette.inkSoft} fontSize="10.8">
                          Левий отделён для служения (Чис 3:5–10)
                        </text>
                        <line x1="520" y1="-186" x2="750" y2="-186" stroke={palette.megaBorder} strokeWidth="1" />
                        {tribesScene.priestlyChain.slice(0, 6).map((p, idx) => (
                          <g
                            key={p.id}
                            className="g09-node--interactive"
                            data-spatial-hit="true"
                            onClick={() => handleOpenPerson(p)}
                          >
                            <text
                              x={522 + (idx % 2) * 114}
                              y={-162 + Math.floor(idx / 2) * 28}
                              fill={palette.ink}
                              fontSize="12"
                              fontWeight="600"
                            >
                              • {p.name.ru}
                            </text>
                          </g>
                        ))}
                      </g>

                      {/* Judah Messianic Branch */}
                      <path
                        d="M 452 0 C 472 0, 480 28, 502 28"
                        fill="none"
                        stroke={palette.messianic}
                        strokeWidth="2.6"
                      />
                      <g>
                        <rect
                          x="502"
                          y="-26"
                          width="266"
                          height="196"
                          rx="14"
                          fill="url(#g09-card-grad)"
                          stroke={palette.messianic}
                          strokeWidth="2"
                          filter="url(#g09-card-shadow)"
                        />
                        <text x="520" y="4" fill={palette.goldLo} fontSize="13.5" fontWeight="700">
                          Мессианская линия
                        </text>
                        <text x="520" y="22" fill={palette.inkSoft} fontSize="10.8">
                          Через Иуду — Царь и Мессия (Быт 49:10)
                        </text>
                        <line x1="520" y1="32" x2="750" y2="32" stroke={palette.megaBorder} strokeWidth="1" />
                        {tribesScene.messianicPreview.slice(0, 6).map((p, idx) => (
                          <g
                            key={p.id}
                            className="g09-node--interactive"
                            data-spatial-hit="true"
                            onClick={() => handleOpenPerson(p)}
                          >
                            <text
                              x={522 + (idx % 2) * 114}
                              y={56 + Math.floor(idx / 2) * 28}
                              fill={p.role === 'messiah' ? palette.goldLo : palette.ink}
                              fontSize="12"
                              fontWeight={p.role === 'messiah' ? '700' : '600'}
                            >
                              {idx > 0 ? '→ ' : ''}{p.name.ru}
                            </text>
                          </g>
                        ))}
                        <text x="520" y="150" fill={palette.inkSoft} fontSize="10.5" fontStyle="italic">
                          Нажмите имя для деталей L2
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
                    role="button"
                    tabIndex={0}
                    aria-label="Иаков (Израиль) — открыть карточку патриарха"
                    onClick={() => handleOpenPerson(tribesScene.jacob)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenPerson(tribesScene.jacob);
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
                    <SpatialIcon id="ladder" x={-14} y={isCompactStage ? -54 : -68} size={isCompactStage ? 26 : 32} color={palette.goldLo} />
                    <text x="0" y={isCompactStage ? -8 : -12} textAnchor="middle" fill={palette.ink} fontSize={isCompactStage ? '19' : '22'} fontWeight="700">
                      Иаков
                    </text>
                    <text x="0" y={isCompactStage ? 12 : 10} textAnchor="middle" fill={palette.goldLo} fontSize="13" fontStyle="italic">
                      (Израиль)
                    </text>
                    <text x="0" y={isCompactStage ? 33 : 34} textAnchor="middle" fill={palette.inkSoft} fontSize="10.5">
                      12 сыновей · Быт 35
                    </text>
                    {!isCompactStage && (
                      <text x="0" y="54" textAnchor="middle" fill={palette.inkFaint} fontSize="10">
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
                    return (
                      <g
                        key={son.id}
                        className="g09-node g09-node--interactive"
                        data-spatial-hit="true"
                        data-g09-tribe-son={son.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`${son.order}. ${son.person.name.ru} (${son.ref}) — открыть L2`}
                        onClick={() => handleOpenPerson(son.person)}
                        onKeyDown={e => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenPerson(son.person);
                          }
                        }}
                      >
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
                          cx={son.x + 18}
                          cy={son.y + 18}
                          r="11"
                          fill={accent}
                        />
                        <text
                          x={son.x + 18}
                          y={son.y + 22}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="10.5"
                          fontWeight="700"
                        >
                          {son.order}
                        </text>
                        {/* Symbolic Tribe Emblem */}
                        <circle
                          cx={son.x + son.w - 22}
                          cy={son.y + 24}
                          r="14"
                          fill={palette.paper0}
                          stroke={accent}
                          strokeWidth="1.1"
                        />
                        <SpatialIcon
                          id={son.icon}
                          x={son.x + son.w - 31}
                          y={son.y + 15}
                          size={18}
                          color={accent}
                        />
                        <text
                          x={son.x + 35}
                          y={son.y + 24}
                          fill={palette.ink}
                          fontSize="13.5"
                          fontWeight="700"
                        >
                          {son.person.name.ru}
                        </text>
                        <text x={son.x + 14} y={son.y + 44} fill={palette.inkSoft} fontSize="10.2">
                          {compactSvgLabel(son.ref, 22)}
                        </text>
                        <text
                          x={son.x + 14}
                          y={son.y + 58}
                          fill={motherReviewed ? palette.patriarch : palette.inkFaint}
                          fontSize="9.5"
                        >
                          {motherReviewed
                            ? `● ${son.scriptureMother} · проверено`
                            : `○ ${son.scriptureMother} · вне среза`}
                        </text>
                      </g>
                    );
                  })}
                </g>
              )}

              {/* ── LEVEL 1: ABRAHAM'S FAMILY (REF09) ── */}
              {nav.level !== 'l0' && abrahamScene && (
                <g data-g09-scene="l1-abraham-family">
                  {/* Parent Edges */}
                  {abrahamScene.parentEdges.map((edge, idx) => {
                    const x1 = edge.from.x + edge.from.w / 2;
                    const y1 = edge.from.y + edge.from.h;
                    const x2 = edge.to.x + edge.to.w / 2;
                    const y2 = edge.to.y;
                    const midY = (y1 + y2) / 2;
                    const isMother = edge.role === 'mother';
                    const rel = edge.relation;
                    const pathD = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
                    return (
                      <g
                        key={`pe-${idx}`}
                        className={rel ? 'g09-node--interactive' : undefined}
                        data-spatial-hit={rel ? 'true' : undefined}
                        data-g09-relation-hit={rel ? rel.id : undefined}
                        role={rel ? 'button' : undefined}
                        tabIndex={rel ? 0 : undefined}
                        aria-label={rel ? `Основание связи: ${edge.from.person.name.ru} → ${edge.to.person.name.ru}` : undefined}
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
                        <path
                          d={pathD}
                          fill="none"
                          stroke={isMother ? palette.patriarch : palette.gold}
                          strokeWidth={isMother ? '1.6' : '2.2'}
                          strokeDasharray={isMother ? '4 4' : undefined}
                        />
                        {rel && (
                          <path
                            d={pathD}
                            fill="none"
                            stroke="transparent"
                            strokeWidth="18"
                          />
                        )}
                      </g>
                    );
                  })}

                  {/* Spouse Pair Connectors */}
                  {abrahamScene.spousePairs.map((pair, idx) => {
                    const x1 = pair.from.x + pair.from.w;
                    const y1 = pair.from.y + pair.from.h / 2;
                    const x2 = pair.to.x;
                    const y2 = pair.to.y + pair.to.h / 2;
                    const mx = (x1 + x2) / 2;
                    const my = (y1 + y2) / 2;
                    const rel = pair.relation;
                    return (
                      <g
                        key={`sp-${idx}`}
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
                        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={palette.relation} strokeWidth="2" strokeDasharray="3 3" />
                        <circle cx={mx} cy={my} r="10" fill={palette.cardTop} stroke={palette.relation} strokeWidth="1.4" />
                        <text x={mx} y={my + 4} textAnchor="middle" fill={palette.inkSoft} fontSize="11">⚭</text>
                      </g>
                    );
                  })}

                  {/* Person Cards */}
                  {abrahamScene.placements.map(item => {
                    const accent = item.person.gender === 'f' ? palette.cainite : palette.gold;
                    const years = item.person.chronology?.mt?.lifespan
                      ? ` · ${item.person.chronology.mt.lifespan} л.`
                      : '';
                    return (
                      <g
                        key={item.person.id}
                        className="g09-node g09-node--interactive"
                        data-spatial-hit="true"
                        data-g09-family-person={item.person.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`${item.person.name.ru}${item.note ? ` (${item.note})` : ''}`}
                        onClick={() => handleOpenPerson(item.person)}
                        onKeyDown={e => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenPerson(item.person);
                          }
                        }}
                      >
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
                        <circle
                          cx={item.x + item.w - 22}
                          cy={item.y + 23}
                          r="13"
                          fill={palette.paper0}
                          stroke={accent}
                          strokeWidth="1.15"
                        />
                        <SpatialIcon
                          id={item.icon}
                          x={item.x + item.w - 30}
                          y={item.y + 15}
                          size={16}
                          color={accent}
                        />
                        <text x={item.x + 12} y={item.y + 27} fill={palette.ink} fontSize="14.5" fontWeight="700">
                          {item.person.name.ru}
                        </text>
                        {item.note && (
                          <text x={item.x + 12} y={item.y + 47} fill={palette.inkSoft} fontSize="10.8">
                            {compactSvgLabel(item.note, abrahamScene.compactLayout ? 22 : 25)}
                          </text>
                        )}
                        <text x={item.x + 12} y={item.y + 67} fill={palette.inkFaint} fontSize="10">
                          {compactSvgLabel(`${item.person.ref}${years}`, 24)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Honest editorial note */}
                  {abrahamScene.compactLayout ? (
                    <g data-g09-family-footnote>
                      <text x="0" y="778" textAnchor="middle" fill={palette.inkSoft} fontSize="10.5" fontStyle="italic">
                        Агарь, Измаил, Валла, Зелфа и Дина (реф. №09) пока вне
                      </text>
                      <text x="0" y="795" textAnchor="middle" fill={palette.inkSoft} fontSize="10.5" fontStyle="italic">
                        сертифицированного 154-среза и здесь не домысливаются.
                      </text>
                    </g>
                  ) : (
                    <text x="-410" y="732" fill={palette.inkSoft} fontSize="11.5" fontStyle="italic" data-g09-family-footnote>
                      {abrahamScene.pendingNotes[0]}
                    </text>
                  )}
                </g>
              )}

              {/* ── LEVEL 1: GENERAL / GOSPEL CLUSTER BRANCH ── */}
              {nav.level !== 'l0' && branchScene && (
                <g data-g09-scene={`l1-${branchScene.cluster.id}`}>
                  {branchScene.edges.map((edge, idx) => {
                    const from = branchScene.cards.find(c => c.person.id === edge.fromId);
                    const to = branchScene.cards.find(c => c.person.id === edge.toId);
                    if (!from || !to) return null;
                    return (
                      <line
                        key={`be-${idx}`}
                        x1={from.x + from.w / 2}
                        y1={from.y + from.h / 2}
                        x2={to.x + to.w / 2}
                        y2={to.y + to.h / 2}
                        stroke={edge.role === 'mother' ? palette.patriarch : palette.gold}
                        strokeWidth="1.5"
                        strokeDasharray={edge.role === 'mother' ? '4 4' : undefined}
                        opacity="0.58"
                      />
                    );
                  })}
                  {branchScene.cards.map(card => (
                    <g
                      key={`${card.person.id}-${card.order}`}
                      className="g09-node g09-node--interactive"
                      data-spatial-hit="true"
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenPerson(card.person)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleOpenPerson(card.person);
                        }
                      }}
                    >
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
                      <text x={card.x + 12} y={card.y + 25} fill={palette.ink} fontSize="13.5" fontWeight="700">
                        {branchScene.mode === 'gospel' ? `${card.order}. ` : ''}{card.person.name.ru}
                      </text>
                      <text x={card.x + 12} y={card.y + 44} fill={palette.inkSoft} fontSize="10.5">
                        {compactSvgLabel(card.ref ?? card.person.ref, 26)}
                      </text>
                    </g>
                  ))}
                </g>
              )}
            </g>
          </svg>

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
            </div>
          )}

          {/* Bottom Floating Legend (REF04) */}
          <div className="g09-legend" aria-label="Легенда линий">
            <span><i style={{ background: palette.messianic }} /> Мессианская линия</span>
            <span><i style={{ background: palette.patriarch }} /> Патриархи</span>
            <span><i style={{ background: palette.matthew }} /> Матфей 1 · по закону</span>
            <span><i style={{ background: palette.luke }} /> Лука 3</span>
            <span><i style={{ background: palette.cainite }} /> Народы / побочные</span>
            <span><i className="is-dashed" style={{ borderColor: palette.goldLo }} /> Перерыв поколений / материнская</span>
          </div>
        </div>

        {/* Right Navigator Panel (REF04) — yields cleanly when L2 DetailPanel or RelationshipInspector is open */}
        {rightOpen && !hasActiveDrawer && (
          <aside className="g09-right-rail" aria-label="Навигатор и фильтры">
            <div className="g09-rail-header">
              <span>Навигатор</span>
              <button
                type="button"
                className="g09-icon-btn"
                onClick={() => setRightOpen(false)}
                aria-label="Свернуть навигатор"
              >
                »
              </button>
            </div>

            {/* Live Minimap */}
            <div className="g09-minimap-box">
              <div className="g09-minimap-box__label">Мини-карта</div>
              <svg
                className="g09-minimap"
                viewBox={`0 0 ${minimapTransform.mw} ${minimapTransform.mh}`}
                onClick={handleMinimapClick}
                aria-label="Мини-карта положения"
              >
                <rect x="0" y="0" width={minimapTransform.mw} height={minimapTransform.mh} rx="8" fill={palette.paper1} />
                {nav.level === 'l0' ? (
                  <>
                    <line
                      x1={(isLandscapeStage ? (sceneData.anchors[0]?.x ?? 0) : isCompactStage ? -128 : 0) * minimapTransform.s + minimapTransform.ox}
                      y1={(isLandscapeStage ? ((sceneData.anchors[0]?.y ?? 14) + (sceneData.anchors[0]?.h ?? 54) / 2) : (sceneData.anchors[0]?.y ?? 0)) * minimapTransform.s + minimapTransform.oy}
                      x2={(isLandscapeStage ? ((sceneData.anchors[sceneData.anchors.length - 1]?.x ?? 1800) + (sceneData.anchors[sceneData.anchors.length - 1]?.w ?? 210)) : isCompactStage ? -128 : 0) * minimapTransform.s + minimapTransform.ox}
                      y2={(isLandscapeStage ? ((sceneData.anchors[0]?.y ?? 14) + (sceneData.anchors[0]?.h ?? 54) / 2) : ((sceneData.anchors[sceneData.anchors.length - 1]?.y ?? 1218) + 40)) * minimapTransform.s + minimapTransform.oy}
                      stroke={palette.gold}
                      strokeWidth="2"
                    />
                    {sceneData.anchors.map(a => (
                      <rect
                        key={`mm-${a.id}`}
                        x={(a.x * minimapTransform.s + minimapTransform.ox)}
                        y={(a.y * minimapTransform.s + minimapTransform.oy)}
                        width={Math.max(4, a.w * minimapTransform.s)}
                        height={Math.max(2, a.h * minimapTransform.s)}
                        rx="2"
                        fill={palette.gold}
                      />
                    ))}
                    {sceneData.clusters.map(c => (
                      <rect
                        key={`mmc-${c.id}`}
                        x={(c.x * minimapTransform.s + minimapTransform.ox)}
                        y={(c.y * minimapTransform.s + minimapTransform.oy)}
                        width={Math.max(4, c.w * minimapTransform.s)}
                        height={Math.max(2, c.h * minimapTransform.s)}
                        rx="2"
                        fill={toneColor(c.tone, palette)}
                        opacity={c.admittedCount > 0 ? 0.75 : 0.25}
                      />
                    ))}
                  </>
                ) : (
                  <circle
                    cx={0 * minimapTransform.s + minimapTransform.ox}
                    cy={0 * minimapTransform.s + minimapTransform.oy}
                    r="16"
                    fill="none"
                    stroke={palette.gold}
                    strokeWidth="2"
                  />
                )}
                <rect
                  x={minimapTransform.vx}
                  y={minimapTransform.vy}
                  width={Math.max(8, minimapTransform.vw)}
                  height={Math.max(8, minimapTransform.vh)}
                  fill="none"
                  stroke={palette.goldLo}
                  strokeWidth="1.6"
                />
              </svg>
              <div className="g09-zoom-row">
                <button type="button" className="g09-btn" onClick={() => zoomAtPoint(0.84)} aria-label="Отдалить">−</button>
                <span>{zoomPercent}%</span>
                <button type="button" className="g09-btn" onClick={() => zoomAtPoint(1.18)} aria-label="Приблизить">+</button>
                <button type="button" className="g09-btn g09-btn--icon" onClick={fitCurrentScene} aria-label="Вместить" title="Вместить">
                  <FitViewIcon />
                </button>
              </div>
            </div>

            {/* Search */}
            <div className="g09-nav-block">
              <label htmlFor="g09-spatial-search" className="g09-nav-label">Поиск персоны</label>
              <input
                id="g09-spatial-search"
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && autoMatch) {
                    e.preventDefault();
                    handleChooseSearchPerson(autoMatch);
                  }
                }}
                placeholder="Авраам, Иуда, Давид…"
              />
              {query.trim() && (
                <ul className="g09-search-list" role="listbox" aria-label="Результаты поиска">
                  {searchResults.slice(0, 6).map(r => (
                    <li key={r.person.id}>
                      <button
                        type="button"
                        onClick={() => handleChooseSearchPerson(r.person)}
                        aria-label={genealogySearchOptionLabel(r.person)}
                      >
                        <strong>{r.person.name.ru}</strong>
                        <small>{genealogySearchOptionContext(r.person)}</small>
                      </button>
                    </li>
                  ))}
                  {searchResults.length === 0 && <li className="g09-search-none">Ничего не найдено</li>}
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
                  <span>От Адама до Христа (L0)</span>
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
              <strong>Группы вне текущего 154-среза:</strong>{' '}
              {UNPOPULATED_DRAFT_CLUSTERS.map(item => `${item.label} (${item.ref})`).join(' · ')}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
