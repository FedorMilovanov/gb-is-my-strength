import { Component, useMemo, useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import type { ErrorInfo, ReactNode, KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  ReactFlow, Background, MiniMap, useNodesState, BaseEdge, getSmoothStepPath,
  type Node, type Edge, type EdgeProps, ConnectionLineType, type ReactFlowInstance, type Viewport,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { Person, Era, LineageFilter, RuntimeGenealogyRelation } from './types';
import { getLineStyle, NODE_W, NODE_H } from './theme';
import { projectGenealogy, overviewIds, fitGenealogyView, centerOf, getDetailLevel, MIN_ZOOM, MAX_ZOOM, boxesOverlap } from './semanticGraph';
import './GenealogyTree.css';
import { buildLayout, computeFocusLineage } from './layout';
import { matchesLineage } from './focusGraph';
import { PersonCardContent, CompactPersonCard } from './PersonNode';
import { DetailPanel } from './DetailPanel';
import { SplitView } from './SplitView';
import { RelationshipInspector } from './RelationshipInspector';
import { SpatialAtlasView } from './SpatialAtlasView';
import { FitViewIcon, SpatialIcon } from './spatialIcons';
import { atlasModeFromUrl, type AtlasMode } from './spatialScene';
import {
  automaticGenealogySearchResult,
  genealogySearchOptionContext,
  genealogySearchOptionLabel,
  searchGenealogyPeople,
} from './search';

// The full-detail graph uses the routes calculated by the same layout engine
// that placed the cards. Generic smoothstep edges share horizontal midlines
// in multi-parent families and can intercept each other's pointer targets.
// Semantic overview/folded edges keep their existing compact routing.
function GenealogyRoutedEdge(props: EdgeProps) {
  const { id, data, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition,
    markerStart, markerEnd, style, interactionWidth } = props;
  const points = data?.routePoints as { x: number; y: number }[] | undefined;
  const path = points && points.length >= 2
    ? points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x},${point.y}`).join(' ')
    : getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition })[0];
  // React Flow's BaseEdge defaults interactionWidth to 20 CSS px, and that value
  // lives inside the zoom transform, so at the overview zooms this graph actually
  // runs at the pointer band collapses to a few screen pixels. The contract
  // requires a 44 px minimum target everywhere else, so edges must meet the same
  // bar rather than relying on a default that was never re-validated under zoom.
  // interactionWidth arrives already scaled by the camera for this reason.
  return <BaseEdge id={id} path={path} markerStart={markerStart} markerEnd={markerEnd}
    style={style} interactionWidth={interactionWidth ?? 44} />;
}

const GENEALOGY_EDGE_TYPES = { 'genealogy-routed': GenealogyRoutedEdge };

const LINEAGE_FILTERS = [
  { id: 'all' as LineageFilter, label: 'Все' },
  { id: 'messianic' as LineageFilter, label: 'Мессианская' },
  { id: 'cainite' as LineageFilter, label: 'Каинова' },
  { id: 'neutral' as LineageFilter, label: 'Прочие' },
];

type GenealogyTreeProps = { persons: Person[]; eras?: Era[]; relations?: RuntimeGenealogyRelation[] };
type GenealogyErrorBoundaryState = { hasError: boolean };

class GenealogyErrorBoundary extends Component<{ children: ReactNode }, GenealogyErrorBoundaryState> {
  state: GenealogyErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): GenealogyErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[genealogy] interactive tree crashed', error, info.componentStack);
  }

  private retry = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <section
        className="genealogy-fallback"
        role="alert"
        aria-live="assertive"
        data-genealogy-fallback
      >
        <div className="genealogy-fallback__content">
          <h2 className="genealogy-fallback__title">
            Интерактивное древо временно не загрузилось
          </h2>
          <p className="genealogy-fallback__copy">
            Основной текст страницы сохранён. Можно повторно запустить только интерактивное древо без перезагрузки страницы.
          </p>
          <button
            className="genealogy-fallback__retry"
            type="button"
            onClick={this.retry}
          >
            Повторить загрузку древа
          </button>
        </div>
      </section>
    );
  }
}

function GenealogyTreeContent({ persons, eras, relations = [] }: GenealogyTreeProps) {
  const treeRoot = useRef<HTMLDivElement | null>(null);
  const [rfInstance, setRfInstance] = useState<ReactFlowInstance | null>(null);
  const [search, setSearch] = useState('');
  const [searchSelectionId, setSearchSelectionId] = useState<string | null>(null);
  const [searchCursor, setSearchCursor] = useState(-1);
  const [showLineage, setShowLineage] = useState<LineageFilter>('all');
  const [showGolden, setShowGolden] = useState(true);
  const [selected, setSelected] = useState<Person | null>(null);
  const [pathTarget, setPathTarget] = useState<string>();
  useEffect(() => {
    if (!selected) setPathTarget(undefined);
  }, [selected]);
  const [selectedRelation, setSelectedRelation] = useState<RuntimeGenealogyRelation | null>(null);
  const [relationReturnFocusId, setRelationReturnFocusId] = useState<string | null>(null);
  const splitOpener = useRef<HTMLButtonElement | null>(null);
  const [showMiniMap, setShowMiniMap] = useState(false);
  const [showSplit, setShowSplit] = useState(false);
  const canvasRoot = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState<Viewport>({ x: 0, y: 0, zoom: 0.04 });
  const detailLevel = getDetailLevel(camera.zoom);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [keyboardTarget, setKeyboardTarget] = useState<{ id: string } | null>(null);
  const spatialReturnFocusRef = useRef<(HTMLElement | SVGElement) | null>(null);
  const [spatialNavTarget, setSpatialNavTarget] = useState<{ id: string; seq: number } | null>(null);
  const [tourIndex, setTourIndex] = useState(-1);
  const [atlasMode, setAtlasMode] = useState<AtlasMode>(() =>
    typeof window === 'undefined' ? 'spatial' : atlasModeFromUrl(new URLSearchParams(window.location.search)),
  );
  const returningToMode = useRef(false);
  const focusModeToggle = useRef(false);

  const applyAtlasMode = useCallback((nextMode: AtlasMode) => {
    setSelected(null);
    setSelectedRelation(null);
    setRelationReturnFocusId(null);
    setKeyboardTarget(null);
    setSpatialNavTarget(null);
    setTourIndex(-1);
    setShowSplit(false);
    setRfInstance(null);
    setCanvasSize({ width: 0, height: 0 });
    focusModeToggle.current = true;
    setAtlasMode(nextMode);
  }, []);

  useLayoutEffect(() => {
    if (!focusModeToggle.current) return;
    focusModeToggle.current = false;
    const selector = atlasMode === 'spatial' ? '[data-g09-exit-spatial]' : '[data-genealogy-atlas-toggle]';
    treeRoot.current?.querySelector<HTMLButtonElement>(selector)?.focus({ preventScroll: true });
  }, [atlasMode]);

  useEffect(() => {
    const restoreMode = () => {
      returningToMode.current = false;
      const next = atlasModeFromUrl(new URLSearchParams(window.location.search));
      // Navigation inside one atlas belongs to SpatialAtlasView.
      if (next !== atlasMode) applyAtlasMode(next);
    };
    window.addEventListener('popstate', restoreMode);
    return () => window.removeEventListener('popstate', restoreMode);
  }, [atlasMode, applyAtlasMode]);

  const switchAtlasMode = useCallback((nextMode: AtlasMode) => {
    if (nextMode === atlasMode || returningToMode.current) return;
    // Reverse a direct toggle through its original entry. This preserves the
    // branch and camera and avoids accumulating a stack of alternating modes.
    if (window.history.state?.g09ReturnMode === nextMode && window.history.length > 1) {
      returningToMode.current = true;
      window.history.back();
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.set('atlas', nextMode === 'spatial' ? 'svg' : 'classic');
    if (nextMode === 'classic') {
      url.searchParams.delete('person');
      url.searchParams.delete('cluster');
      url.searchParams.delete('extent');
    }
    window.history.pushState({ g09ReturnMode: atlasMode }, '', url.toString());
    applyAtlasMode(nextMode);
  }, [atlasMode, applyAtlasMode]);

  // ── Layout (source of truth) ──
  const { nodes: laidNodes, edges: laidEdges, goldenPath, bounds } = useMemo(
    () => buildLayout(persons, { showGolden, showLineage }), [persons, showGolden, showLineage],
  );

  // ── Search match ──
  const searchResults = useMemo(() => searchGenealogyPeople(persons, search), [persons, search]);
  const visibleSearchResults = useMemo(() => searchResults.slice(0, 8), [searchResults]);
  const searchMatch = useMemo(() => {
    if (!search.trim()) return null;
    if (searchSelectionId) {
      return searchResults.find(result => result.person.id === searchSelectionId)?.person ?? null;
    }
    return automaticGenealogySearchResult(searchResults, search);
  }, [search, searchResults, searchSelectionId]);
  const [searchDismissed, setSearchDismissed] = useState(false);
  const searchNeedsChoice = Boolean(!searchDismissed && search.trim() && !searchMatch && searchResults.length > 1);
  const searchListId = 'genealogy-person-search-results';
  const activeSearchOptionId = searchNeedsChoice && searchCursor >= 0 && visibleSearchResults[searchCursor]
    ? `genealogy-search-option-${visibleSearchResults[searchCursor].person.id}`
    : undefined;

  useEffect(() => {
    if (!searchNeedsChoice) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('.genealogy-person-search')) return;
      setSearchDismissed(true);
      setSearchCursor(-1);
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => document.removeEventListener('pointerdown', handlePointerDown, true);
  }, [searchNeedsChoice]);

  const chooseSearchPerson = useCallback((id: string) => {
    setSearchSelectionId(id);
    setSearchDismissed(false);
    setSearchCursor(-1);
    setActiveId(null);
    setSelected(null);
    setSelectedRelation(null);
    setRelationReturnFocusId(null);
  }, []);

  useEffect(() => {
    if (!activeSearchOptionId) return;
    const activeOption = treeRoot.current?.querySelector<HTMLElement>(`#${CSS.escape(activeSearchOptionId)}`);
    activeOption?.scrollIntoView({ block: 'nearest' });
  }, [activeSearchOptionId, searchCursor]);

  useEffect(() => {
    const node = canvasRoot.current;
    if (!node) return;
    let resizeFrame: number | null = null;
    const observer = new ResizeObserver(([entry]) => {
      const next = { width: entry.contentRect.width, height: entry.contentRect.height };
      if (resizeFrame !== null) cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = null;
        setCanvasSize(current => current.width === next.width && current.height === next.height ? current : next);
      });
    });
    observer.observe(node);
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => setReducedMotion(motion.matches);
    updateMotion();
    motion.addEventListener('change', updateMotion);
    return () => {
      observer.disconnect();
      if (resizeFrame !== null) cancelAnimationFrame(resizeFrame);
      motion.removeEventListener('change', updateMotion);
    };
  }, [atlasMode]);

  const fitOverview = useCallback(() => {
    const ids = overviewIds(laidNodes);
    if (!rfInstance || !canvasSize.width || !canvasSize.height) return;
    const viewport = fitGenealogyView(laidNodes.filter(n => ids.has(n.id)), canvasSize.width, canvasSize.height);
    void rfInstance.setViewport(viewport, { duration: 0 });
  }, [laidNodes, canvasSize, rfInstance]);

  // Search, filters and resize share one camera decision. In particular, a
  // search that clears an excluding filter must not race a second fit command.
  // onInit is deferred by ReactFlow. A size observation can win that race,
  // so both the instance and the dimensions must participate in this effect.
  const lastFrame = useRef<{ width: number; height: number; filter: string; searchId: string | null } | null>(null);
  useEffect(() => {
    const instance = rfInstance;
    if (!instance) { lastFrame.current = null; return; }
    if (!canvasSize.width || !canvasSize.height) return;
    const before = lastFrame.current ?? { width: 0, height: 0, filter: '', searchId: null };
    const resized = before.width !== canvasSize.width || before.height !== canvasSize.height;
    const filterChanged = before.filter !== showLineage;
    const searchId = searchMatch?.id ?? null;
    if (searchMatch) {
      const node = laidNodes.find(n => n.id === searchMatch.id);
      if (!node) { setShowLineage('all'); setActiveId(null); setSelected(null); return; }
      if (searchId !== before.searchId || filterChanged || resized) {
        const center = centerOf(node);
        void instance.setCenter(center.x, center.y, { zoom: 1.2, duration: 0 });
      }
    } else if (!before.width || filterChanged || (resized && getDetailLevel(instance.getZoom()) === 0)) {
      fitOverview();
    } else if (resized) {
      const current = instance.getViewport();
      void instance.setViewport({ ...current, x: current.x + (canvasSize.width - before.width) / 2,
        y: current.y + (canvasSize.height - before.height) / 2 }, { duration: 0 });
    }
    lastFrame.current = { ...canvasSize, filter: showLineage, searchId };
  }, [rfInstance, canvasSize, showLineage, searchMatch, laidNodes, fitOverview]);

  const worldExtent = useMemo<[[number, number], [number, number]]>(() => [
    [bounds.x - 300, bounds.y - 300],
    [bounds.x + bounds.width + 300, bounds.y + bounds.height + 300],
  ], [bounds.x, bounds.y, bounds.width, bounds.height]);

  // ── Focus lineage: when activeId is set, compute ancestor+descendant set ──
  const focusLineageIds = useMemo(() => {
    if (!activeId) return null;
    return computeFocusLineage(persons, activeId);
  }, [activeId, persons]);

  const projection = useMemo(() => projectGenealogy(laidNodes, laidEdges, camera.zoom,
    [activeId, searchMatch?.id].filter((id): id is string => Boolean(id)), goldenPath),
  [laidNodes, laidEdges, camera.zoom, activeId, searchMatch, goldenPath]);
  const visibleNodeIds = projection.visibleIds;

  const overviewCenters = projection.positions;
  // Two entries into the canvas: the current person's connections and
  // their card. Do not send Tab through every path and every offscreen node.
  const keyboardPeople = useMemo(() => [...visibleNodeIds], [visibleNodeIds]);
  const keyboardPerson = [activeId, searchMatch?.id, 'adam'].find(id => id && visibleNodeIds.has(id)) ?? keyboardPeople[0];
  const [edgeCursor, setEdgeCursor] = useState<string | null>(null);
  const edgeOpener = useRef<SVGGElement | null>(null);
  const edgeChoices = useMemo(() => projection.edges.filter(edge =>
    projection.level === 0 || edge.source === keyboardPerson || edge.target === keyboardPerson),
  [projection, keyboardPerson]);
  const currentEdge = edgeChoices.find(edge => edge.id === edgeCursor) ?? edgeChoices[0];
  const personNames = useMemo(() => new Map(persons.map(p => [p.id, p.name.ru])), [persons]);
  const edgeName = useCallback((edge: Edge) => edge.ariaLabel ||
    `${personNames.get(edge.source)} — ${personNames.get(edge.target)}. Открыть основание связи`, [personNames]);

  // ── Compute display nodes with dimming/focus ──
  const displayNodes: Node[] = useMemo(() => {
    return laidNodes.map(n => {
      const d = n.data as any;
      const isHighlighted = n.id === searchMatch?.id;
      const isInFocus = focusLineageIds?.has(n.id) ?? false;
      const isDimmed = focusLineageIds ? !isInFocus : false;
      const semanticHidden = !visibleNodeIds.has(n.id);
      const center = overviewCenters.get(n.id) ?? centerOf(n);
      const cardData = { ...d, highlighted: isHighlighted, dimmed: isDimmed, focused: focusLineageIds ? isInFocus : false };
      const compact = projection.level !== 2;
      return {
        ...n,
        hidden: false,
        focusable: !semanticHidden,
        domAttributes: semanticHidden ? undefined : {
          tabIndex: n.id === keyboardPerson ? 0 : -1,
          'aria-roledescription': 'карточка',
          'aria-describedby': 'genealogy-card-help',
        },
        // React Flow v12 ставит role="group" только focusable-узлам; у скрытых
        // семантическим зумом узлов роли нет, и aria-label на <div> без роли
        // запрещён (axe aria-prohibited-attr) — имя экспонируем только там,
        // где элемент действительно доступен.
        ariaLabel: semanticHidden ? undefined : `${d.name}: открыть сведения и семью`,
        // Keep ReactFlow's measured node box stable across semantic zoom. The
        // compact card is centred inside it and may overflow visually, which
        // prevents the 154-node ResizeObserver set from thrashing on zoom.
        position: { x: center.x - NODE_W / 2, y: center.y - NODE_H / 2 },
        width: NODE_W,
        height: NODE_H,
        style: { width: NODE_W, height: NODE_H, pointerEvents: semanticHidden ? 'none' : 'auto' },
        data: {
          ...cardData,
          label: (
            <div aria-hidden={semanticHidden || undefined} style={{
              position: compact ? 'absolute' : undefined,
              left: compact ? `calc(${(NODE_W - projection.width) / 2}px)` : undefined,
              top: compact ? `calc(${(NODE_H - projection.height) / 2}px)` : undefined,
              width: compact ? projection.width : undefined,
              height: compact ? projection.height : undefined,
              visibility: semanticHidden ? 'hidden' : 'visible',
              transform: compact ? `scale(${projection.scale})` : undefined,
              transformOrigin: '0 0',
            }}>
              {compact ? <CompactPersonCard personId={n.id} data={cardData} overview={projection.level === 0} />
                : <PersonCardContent data={cardData} />}
            </div>
          ),
        },
      };
    });
  }, [laidNodes, visibleNodeIds, searchMatch, activeId, focusLineageIds, projection, overviewCenters, keyboardPerson]);

  // ReactFlow's controlled nodes must retain measured geometry. Replacing the
  // input with fresh objects without `measured` resets the wrappers and can hide
  // the keyboard destination until ResizeObserver measures them again.
  const [flowNodes, setFlowNodes, onNodesChange] = useNodesState(displayNodes);
  useLayoutEffect(() => {
    setFlowNodes(current => {
      if (current === displayNodes) return current;
      const previous = new Map(current.map(node => [node.id, node]));
      return displayNodes.map(node => ({
        ...node,
        measured: previous.get(node.id)?.measured,
      }));
    });
  }, [displayNodes, setFlowNodes]);

  // Apply keyboard focus after React has committed the changed node/card state.
  // A new request object also handles navigation to an already active person.
  useLayoutEffect(() => {
    if (!keyboardTarget || showSplit) return;
    if (atlasMode === 'spatial') {
      const saved = spatialReturnFocusRef.current;
      if (saved && saved.isConnected && treeRoot.current?.contains(saved) && !saved.hasAttribute('data-g09-tour')) {
        saved.focus({ preventScroll: true });
        spatialReturnFocusRef.current = null;
        setKeyboardTarget(null);
        return;
      }
      const esc = CSS.escape(keyboardTarget.id);
      const spatialNode = treeRoot.current?.querySelector<HTMLElement | SVGElement>(
        `[data-g09-anchor="${esc}"], [data-g09-card="${esc}"], [data-g09-fan-person="${esc}"], [data-g09-tribe-son="${esc}"], [data-g09-family-person="${esc}"]`,
      );
      if (spatialNode && spatialNode.tabIndex >= 0) {
        spatialNode.focus({ preventScroll: true });
      } else {
        const fallback = (saved && saved.isConnected && treeRoot.current?.contains(saved) ? saved : null)
          ?? treeRoot.current?.querySelector<HTMLElement>('[data-g09-tour], [data-g09-exit-spatial]');
        fallback?.focus({ preventScroll: true });
      }
      spatialReturnFocusRef.current = null;
      setKeyboardTarget(null);
      return;
    }
    const node = treeRoot.current?.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(keyboardTarget.id)}"]`);
    if (node?.hasAttribute('aria-label') && getComputedStyle(node).visibility === 'visible') {
      node.focus({ preventScroll: true });
      setKeyboardTarget(null);
    }
  }, [keyboardTarget, flowNodes, atlasMode]);

  // ── Compute display edges with focus highlighting ──
  const displayEdges: Edge[] = useMemo(() => {
    let result = projection.level === 2 ? projection.edges.map(edge => edge.data?.routePoints && !edge.data?.collapsed
      ? { ...edge, type: 'genealogy-routed' } : edge) : projection.edges;

    // If focus lineage is active, dim non-focus edges and highlight focus edges
    if (focusLineageIds) {
      result = result.map(e => {
        const inFocus = focusLineageIds.has(e.source) && focusLineageIds.has(e.target);
        if (inFocus) {
          return {
            ...e,
            animated: false,
            style: { ...e.style, strokeWidth: Math.max(Number(e.style?.strokeWidth ?? 1.5), 2.2 / camera.zoom), opacity: 1 },
            // The edge lives inside the zoom transform: keep the pointer band at a
            // constant number of SCREEN pixels, so zooming out never makes a
            // relationship unclickable on a phone.
            interactionWidth: Math.max(44, 44 / camera.zoom),
          };
        }
        return {
          ...e,
          animated: false,
          style: { ...e.style, stroke: (e.style?.stroke as string) || '#888', opacity: 0.12 },
        };
      });
    }
    // SVG edge hit areas overlap at junctions. Draw the explicitly searched
    // person's outgoing connections last, then incoming connections, so
    // unrelated paths cannot cover their pointer targets. Stable order for
    // equal priority; never alter geometry or hide any other edge.
    if (projection.level === 2 && searchMatch?.id) {
      const id = searchMatch.id;
      const priority = (edge: Edge) => edge.source === id ? 2 : edge.target === id ? 1 : 0;
      result = [...result].sort((a, b) => priority(a) - priority(b));
    }
    return result.map((edge): Edge => ({
      ...edge,
      ariaRole: 'button',
      ariaLabel: edgeName(edge),
      domAttributes: {
        tabIndex: edge.id === currentEdge?.id ? 0 : -1,
        'aria-roledescription': edge.data?.collapsed ? 'цепочка поколений' : 'связь',
        'aria-describedby': 'genealogy-edge-help',
      },
    }));
  }, [projection.edges, projection.level, focusLineageIds, camera.zoom, searchMatch?.id, currentEdge, edgeName]);

  // ── Helpers ──
  const focusPerson = useCallback((id: string, zoom?: number, duration = 500) => {
    const n = laidNodes.find(n => n.id === id);
    if (n && rfInstance) rfInstance.setCenter(n.position.x + NODE_W / 2, n.position.y + NODE_H / 2, { zoom: zoom ?? 1.0, duration: reducedMotion ? 0 : duration });
    setActiveId(id);
  }, [laidNodes, reducedMotion, rfInstance]);

  const onNodeClick = useCallback((_evt: React.MouseEvent, node: Node) => {
    setSelectedRelation(null);
    setRelationReturnFocusId(null);
    if (detailLevel < 2) { focusPerson(node.id, 1, 0); setSelected(null); return; }
    // The details panel, not the lineage highlight, owns the toggle.
    // Closing the panel (button/Escape) intentionally keeps activeId so
    // the focused lineage stays highlighted; keying the toggle on
    // activeId made the first re-click after a close silently clear the
    // highlight instead of reopening the panel (GBS-GENEALOGY-POINTER-
    // PANEL-STATE-DESYNC). One re-click must reopen the details.
    if (selected?.id === node.id) {
      setActiveId(null);
      setSelected(null);
      return;
    }
    setActiveId(node.id);
    const p = persons.find(pp => pp.id === node.id);
    if (p) setSelected(p);
  }, [persons, selected, detailLevel, focusPerson]);

  // Click on empty canvas → clear focus
  const onPaneClick = useCallback(() => {
    setActiveId(null);
    setSelected(null);
    setSelectedRelation(null);
    setRelationReturnFocusId(null);
  }, []);

  const changeLineage = useCallback((filter: LineageFilter) => {
    setShowLineage(filter);
    setSearch('');
    setSearchSelectionId(null);
    setSearchCursor(-1);
    const active = persons.find(person => person.id === activeId);
    if (active && !matchesLineage(active, filter)) setActiveId(null);
    if (selected && !matchesLineage(selected, filter)) setSelected(null);
    setTourIndex(-1);
    setSelectedRelation(null);
    setRelationReturnFocusId(null);
  }, [activeId, persons, selected]);

  // Inspecting a step is a temporary view over the open path. Keep the
  // selector, scroll position and original graph opener until the path closes.
  const pathOpener = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (selectedRelation || !pathOpener.current) return;
    const step = pathOpener.current;
    pathOpener.current = null;
    if (step.isConnected) {
      step.focus({ preventScroll: true });
      step.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }, [selectedRelation]);
  const closeRelation = useCallback(() => {
    const returnId = relationReturnFocusId ?? selectedRelation?.from;
    setSelectedRelation(null);
    setRelationReturnFocusId(null);
    if (edgeOpener.current?.isConnected) {
      edgeOpener.current.focus({ preventScroll: true });
      edgeOpener.current = null;
      return;
    }
    if (!pathOpener.current && returnId) setKeyboardTarget({ id: returnId });
  }, [relationReturnFocusId, selectedRelation]);

  const openEdge = useCallback((edge: Edge, opener?: SVGGElement) => {
    const pathIds = edge.data?.pathIds as string[] | undefined;
    if (pathIds?.length) {
      const middle = pathIds[Math.floor(pathIds.length / 2)];
      setSelectedRelation(null);
      setRelationReturnFocusId(null);
      focusPerson(middle, 1, 0);
      if (opener) setKeyboardTarget({ id: middle });
      return;
    }
    const relation = relations.find(item =>
      item.kind === 'parent' && item.from === edge.source && item.to === edge.target);
    if (!relation) return;
    edgeOpener.current = opener ?? null;
    setSelected(null);
    setRelationReturnFocusId(edge.source);
    setSelectedRelation(relation);
  }, [relations, focusPerson]);

  // ── Keyboard nav ──
  const handleGraphKeyDown = useCallback((e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (showSplit || e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    const target = e.target;
    if (!(target instanceof Element) || !treeRoot.current?.contains(target)) return;
    const edgeGroup = target.closest<SVGGElement>('.react-flow__edge[data-id]');
    if (edgeGroup && canvasRoot.current?.contains(edgeGroup)) {
      const edge = displayEdges.find(item => item.id === edgeGroup.dataset.id);
      if (!edge || !['Enter', ' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Enter' || e.key === ' ') {
        if (!e.repeat) openEdge(edge, edgeGroup);
        return;
      }
      const index = edgeChoices.findIndex(item => item.id === edge.id);
      const count = edgeChoices.length;
      if (!count) return;
      const delta = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
      const next = edgeChoices[e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 : (index + delta + count) % count];
      setEdgeCursor(next.id);
      canvasRoot.current.querySelector<SVGGElement>(`.react-flow__edge[data-id="${CSS.escape(next.id)}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (e.key === 'Escape' && selected && target.closest('[data-genealogy-details]')) {
      e.preventDefault();
      e.stopPropagation();
      setSelected(null);
      setKeyboardTarget({ id: selected.id });
      return;
    }
    if (e.key === 'Escape' && selectedRelation && target.closest('[data-genealogy-relation-details]')) {
      e.preventDefault();
      e.stopPropagation();
      closeRelation();
      return;
    }
    // Toolbar, dialogs, links and editable fields own their native keys.
    // Only a focused node inside this atlas can invoke graph navigation.
    const focusedElement = document.activeElement;
    const graphNode = focusedElement instanceof HTMLElement ? focusedElement.closest('.react-flow__node') : null;
    const control = target.closest('button, a, input, textarea, select, summary, [contenteditable], [role="button"], [role="link"]');
    if (!graphNode || !treeRoot.current.contains(graphNode) || (control && control !== graphNode)) return;
    const focusedId = graphNode.getAttribute('data-id');
    const person = persons.find(p => p.id === focusedId);
    if (!person) return;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Enter', ' ', 'Escape'].includes(e.key)) return;
    // This atlas owns family navigation; ReactFlow must not also move/select
    // its editor nodes in response to the same key.
    e.preventDefault();
    e.stopPropagation();
    const availableIds = new Set(laidNodes.map(node => node.id));
    const moveFocus = (id: string | undefined) => {
      if (!id || !availableIds.has(id)) return;
      // Repeated arrow keys must not compete with queued camera animations.
      focusPerson(id, 1, 0);
      setSelected(null);
      setKeyboardTarget({ id });
    };
    switch (e.key) {
      case 'PageUp': case 'PageDown': {
        moveFocus(keyboardPeople[keyboardPeople.indexOf(person.id) + (e.key === 'PageDown' ? 1 : -1)]);
        break;
      }
      case 'ArrowUp': { moveFocus([person.father, person.mother].find(id => id && availableIds.has(id)) ?? undefined); break; }
      case 'ArrowDown': { moveFocus(persons.find(child => availableIds.has(child.id) && (child.father === person.id || child.mother === person.id))?.id); break; }
      case 'ArrowLeft': case 'ArrowRight': {
        const pid = person.father ?? person.mother; if (!pid) break;
        const siblings = persons.filter(sibling => availableIds.has(sibling.id) && (sibling.father === pid || sibling.mother === pid));
        const index = siblings.findIndex(sibling => sibling.id === person.id);
        moveFocus(siblings[index + (e.key === 'ArrowLeft' ? -1 : 1)]?.id);
        break;
      }
      case 'Enter': case ' ': { if (detailLevel < 2) { moveFocus(person.id); } else { setActiveId(person.id); setSelected(person); } break; }
      case 'Escape': setActiveId(null); setSelected(null); break;
    }
  }, [persons, laidNodes, selected, selectedRelation, closeRelation, showSplit, focusPerson, detailLevel,
    keyboardPeople, displayEdges, edgeChoices, openEdge]);

  // ── Golden path tour ──
  const goldenArray = useMemo(() => {
    const arr: string[] = [];
    const byId = new Map(persons.map(p => [p.id, p]));
    let cur = byId.get('jesus');
    const guard = new Set<string>();
    while (cur && !guard.has(cur.id)) { arr.push(cur.id); guard.add(cur.id); if (cur.id === 'jesus' && cur.mother) cur = byId.get(cur.mother); else cur = cur.father ? byId.get(cur.father) : undefined; }
    return arr.reverse();
  }, [persons]);

  const tourActive = tourIndex >= 0;
  const tourPerson = tourActive ? persons.find(p => p.id === goldenArray[tourIndex]) : null;
  const startTour = useCallback(() => {
    setShowLineage('all'); setSearch(''); setSearchSelectionId(null); setSearchDismissed(false); setSearchCursor(-1); setSelected(null); setSelectedRelation(null); setRelationReturnFocusId(null); setTourIndex(0);
    if (goldenArray[0]) {
      if (atlasMode === 'spatial') setActiveId(goldenArray[0]);
      else focusPerson(goldenArray[0], 1, 0);
    }
  }, [goldenArray, focusPerson, atlasMode]);
  const tourNext = useCallback(() => setTourIndex(i => Math.min(i + 1, goldenArray.length - 1)), [goldenArray.length]);
  const tourPrev = useCallback(() => setTourIndex(i => Math.max(i - 1, 0)), []);
  useEffect(() => {
    if (tourIndex < 0 || !goldenArray[tourIndex]) return;
    if (atlasMode === 'spatial') setActiveId(goldenArray[tourIndex]);
    else focusPerson(goldenArray[tourIndex], 1, 0);
  }, [tourIndex, goldenArray, focusPerson, atlasMode]);

  const onEdgeClick = useCallback((_event: React.MouseEvent, edge: Edge) => openEdge(edge), [openEdge]);

  const handleSearchKeyDown = useCallback((event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;

    if (event.key === 'Escape') {
      if (!search) return;
      event.preventDefault();
      setSearch('');
      setSearchSelectionId(null);
      setSearchCursor(-1);
      setActiveId(null);
      setSelected(null);
      setSelectedRelation(null);
      setRelationReturnFocusId(null);
      return;
    }

    if (!searchNeedsChoice) return;

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setSearchCursor(current => {
        if (!visibleSearchResults.length) return -1;
        if (current < 0) return event.key === 'ArrowDown' ? 0 : visibleSearchResults.length - 1;
        return (current + (event.key === 'ArrowDown' ? 1 : -1) + visibleSearchResults.length) % visibleSearchResults.length;
      });
      return;
    }

    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      setSearchCursor(event.key === 'Home' ? 0 : visibleSearchResults.length - 1);
      return;
    }

    if (event.key === 'Enter' && searchCursor >= 0) {
      const result = visibleSearchResults[searchCursor];
      if (!result) return;
      event.preventDefault();
      chooseSearchPerson(result.person.id);
    }
  }, [search, searchNeedsChoice, searchCursor, visibleSearchResults, chooseSearchPerson]);

  const visibleCount = visibleNodeIds.size;
  const visibleFocusCount = focusLineageIds ? laidNodes.filter(n => focusLineageIds.has(n.id) && visibleNodeIds.has(n.id)).length : 0;
  const detailLabel = detailLevel === 0 ? 'Обзор' : detailLevel === 1 ? 'Ключевые' : 'Все детали';
  const resetView = () => { setSearch(''); setSearchSelectionId(null); setSearchCursor(-1); setActiveId(null); setSelected(null); setSelectedRelation(null); setRelationReturnFocusId(null); setTourIndex(-1); fitOverview(); };
  const hasCardsInView = laidNodes.some(node => {
    if (!visibleNodeIds.has(node.id)) return false;
    const center = overviewCenters.get(node.id) ?? centerOf(node);
    return boxesOverlap({ x: center.x * camera.zoom + camera.x - 72, y: center.y * camera.zoom + camera.y - 26, width: 144, height: 52 },
      { x: 0, y: 0, ...canvasSize });
  });
  const focusEra = (eraId: string) => {
    const members = laidNodes.filter(n => n.data.era === eraId);
    if (!members.length || !rfInstance) return;
    setSearch(''); setSearchSelectionId(null); setSearchCursor(-1); setSelected(null); setSelectedRelation(null); setRelationReturnFocusId(null); setActiveId(null); setTourIndex(-1);
    const first = [...members].sort((a, b) => a.position.y - b.position.y)[0];
    focusPerson(first.id, 1, 0);
  };

  return (
    <div ref={treeRoot} className="genealogy-app" data-genealogy-app data-genealogy-level={detailLevel} data-minimap-open={showMiniMap}
      data-genealogy-atlas-mode={atlasMode}
      data-genealogy-active-person={activeId ?? undefined}
      data-genealogy-search-query={search || undefined}
      data-genealogy-search-result-count={searchResults.length}
      data-genealogy-search-needs-choice={searchNeedsChoice ? 'true' : 'false'}
      data-genealogy-search-selection={searchSelectionId ?? undefined}
      data-genealogy-search-person={searchMatch?.id ?? undefined}
      onKeyDownCapture={handleGraphKeyDown}>
      {atlasMode === 'spatial' ? (
        <SpatialAtlasView
          persons={persons}
          relations={relations}
          selected={selected}
          hasActiveDrawer={Boolean(selected || selectedRelation)}
          activeId={activeId}
          showLineage={showLineage}
          showGolden={showGolden}
          onChangeLineage={changeLineage}
          onToggleGolden={() => setShowGolden(g => !g)}
          onSelectPerson={(person, focusId, pathTargetId) => {
            setPathTarget(pathTargetId);
            if (person) {
              const activeEl = document.activeElement;
              spatialReturnFocusRef.current =
                (activeEl instanceof HTMLElement || activeEl instanceof SVGElement) && treeRoot.current?.contains(activeEl)
                  ? activeEl
                  : null;
            }
            setSelectedRelation(null);
            setRelationReturnFocusId(null);
            setSelected(person);
            setActiveId(focusId !== undefined ? focusId : person?.id ?? null);
          }}
          onInspectRelation={relation => {
            const activeEl = document.activeElement;
            spatialReturnFocusRef.current =
              (activeEl instanceof HTMLElement || activeEl instanceof SVGElement) && treeRoot.current?.contains(activeEl)
                ? activeEl
                : null;
            const returnId = selected?.id ?? activeId ?? null;
            setSelected(null);
            setRelationReturnFocusId(returnId);
            setSelectedRelation(relation);
          }}
          onOpenSplit={() => {
            const activeEl = document.activeElement;
            splitOpener.current = activeEl instanceof HTMLButtonElement ? activeEl : null;
            setSelected(null);
            setSelectedRelation(null);
            setRelationReturnFocusId(null);
            setKeyboardTarget(null);
            setShowSplit(true);
          }}
          onStartTour={() => (tourActive ? setTourIndex(-1) : startTour())}
          tourActive={tourActive}
          tourPersonId={tourPerson?.id ?? null}
          navigateTarget={spatialNavTarget}
          tourBanner={
            tourActive && tourPerson ? (
              <div className="genealogy-tour genealogy-tour--spatial" role="group" aria-label="Путешествие по родословию">
                <button type="button" className="g09-btn" onClick={tourPrev} disabled={tourIndex === 0} aria-label="Предыдущий">←</button>
                <div><strong>{tourPerson.name.ru}</strong><span>Шаг {tourIndex + 1} из {goldenArray.length}</span></div>
                <button type="button" className="g09-btn" onClick={tourNext} disabled={tourIndex >= goldenArray.length - 1} aria-label="Следующий">→</button>
                <button
                  type="button"
                  className="g09-btn"
                  onClick={() => {
                    spatialReturnFocusRef.current = treeRoot.current?.querySelector<HTMLButtonElement>('[data-g09-tour]') ?? null;
                    setTourIndex(-1);
                    setSelected(tourPerson);
                  }}
                >
                  Подробнее
                </button>
                <button type="button" className="g09-btn" onClick={() => setTourIndex(-1)} aria-label="Закрыть тур">×</button>
              </div>
            ) : null
          }
          onExitSpatial={() => switchAtlasMode('classic')}
        />
      ) : (
        <>
      <div className="genealogy-toolbar" role="toolbar" aria-label="Управление древом">
        <div className="genealogy-heading"><SpatialIcon id="tree" x={0} y={0} size={29} color="var(--genealogy-gold)" /><h2>Библейские родословия</h2></div>
        <div className="genealogy-primary-tools">
          <div className="genealogy-person-search">
            <input
              type="text"
              role="combobox"
              placeholder="Найти человека…"
              value={search}
              onFocus={() => setSearchDismissed(false)}
              onChange={event => {
                setSearch(event.target.value);
                setSearchSelectionId(null);
                setSearchDismissed(false);
                setSearchCursor(-1);
                setActiveId(null);
                setSelected(null);
                setSelectedRelation(null);
                setRelationReturnFocusId(null);
              }}
              onKeyDown={handleSearchKeyDown}
              aria-label="Поиск по имени"
              aria-autocomplete="list"
              aria-expanded={searchNeedsChoice}
              aria-controls={searchNeedsChoice ? searchListId : undefined}
              aria-activedescendant={activeSearchOptionId}
            />
            {searchNeedsChoice && (
              <div
                id={searchListId}
                className="genealogy-search-popover"
                role="listbox"
                aria-label="Люди с похожим именем"
              >
                {visibleSearchResults.map((result, index) => (
                  <div
                    key={result.person.id}
                    id={`genealogy-search-option-${result.person.id}`}
                    role="option"
                    aria-selected={searchCursor === index}
                    data-person-id={result.person.id}
                    aria-label={genealogySearchOptionLabel(result.person)}
                    onMouseDown={event => {
                      event.preventDefault();
                    }}
                    onClick={() => {
                      chooseSearchPerson(result.person.id);
                    }}
                  >
                    <strong>{result.person.name.ru}</strong>{' '}
                    <span>{genealogySearchOptionContext(result.person)}</span>
                  </div>
                ))}
                {searchResults.length > visibleSearchResults.length && (
                  <p>Ещё {searchResults.length - visibleSearchResults.length} — уточните запрос</p>
                )}
              </div>
            )}
            {Boolean(search.trim()) && searchResults.length === 0 && (
              <div className="genealogy-search-empty" role="status">Ничего не найдено</div>
            )}
          </div>
          <button ref={splitOpener} type="button" onClick={() => {
            setSelected(null);
            setSelectedRelation(null);
            setRelationReturnFocusId(null);
            setKeyboardTarget(null);
            setShowSplit(true);
          }} title="Сравнить Мф/Лк">Мф / Лк</button>
          <button type="button" onClick={startTour} title="Тур" aria-label="Тур: пройти мессианскую нить">Тур</button>
        </div>
        <div className="genealogy-filter-tools" role="group" aria-label="Линии и эпохи">
          {LINEAGE_FILTERS.map(l => <button type="button" key={l.id} onClick={() => changeLineage(l.id)}
            aria-pressed={showLineage === l.id}>{l.label}</button>)}
          <button type="button" onClick={() => setShowGolden(g => !g)} aria-pressed={showGolden}
            title="Золотая мессианская нить">✦ Нить</button>
          <button type="button" data-genealogy-atlas-toggle onClick={() => switchAtlasMode('spatial')}
            aria-pressed={false} title="Открыть атлас семей и колен">Атлас</button>
        </div>
      </div>
      <div className="genealogy-workspace">
        {eras && <nav className="genealogy-eras" aria-label="Эпохи родословия">
          <strong>Эпохи Писания</strong>
          {eras.map(era => (
            <button type="button" key={era.id} onClick={() => focusEra(era.id)}
              disabled={!laidNodes.some(node => node.data.era === era.id)}>
              {era.name}
            </button>
          ))}
        </nav>}
      <div ref={canvasRoot} className="genealogy-canvas">
        <ReactFlow
          nodes={flowNodes} onNodesChange={onNodesChange} edges={displayEdges} edgeTypes={GENEALOGY_EDGE_TYPES}
          onNodeClick={onNodeClick} onPaneClick={onPaneClick}
          onEdgeClick={onEdgeClick}
          onInit={setRfInstance}
          onMoveEnd={(_event, viewport) => setCamera(current => current.x === viewport.x && current.y === viewport.y && current.zoom === viewport.zoom ? current : viewport)}
          defaultViewport={{ x: 0, y: 0, zoom: 0.04 }}
          minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM}
          translateExtent={worldExtent}
          nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} deleteKeyCode={null}
          connectionLineType={ConnectionLineType.SmoothStep} proOptions={{ hideAttribution: true }}
        >
          <Background color="rgba(190,165,117,0.12)" gap={36} size={1} />
          <MiniMap nodeColor={(n: Node) => getLineStyle((n.data as Record<string, string>)?.lineage ?? 'neutral').fill}
            nodeStrokeWidth={3} maskColor="var(--genealogy-minimap-mask)" pannable zoomable style={{ width: 144, height: 96 }} ariaLabel="Мини-карта родословий" />
        </ReactFlow>
        <div className="genealogy-key-help genealogy-key-help--edge">
          {currentEdge && <strong aria-hidden="true">{edgeName(currentEdge)}</strong>}
          <span id="genealogy-edge-help">Стрелки сменят связь. Enter или пробел откроет её. Tab перейдёт к карточке.</span>
        </div>
        <div id="genealogy-card-help" className="genealogy-key-help genealogy-key-help--card">
          Стрелки ведут к родным. Page Up и Page Down листают карточки. Enter открывает сведения.
        </div>
        {!hasCardsInView && canvasSize.width > 0 && <div className="genealogy-empty-view" role="status">
          <p>Карточки остались за пределами экрана</p><button type="button" onClick={resetView}>Вернуться к обзору</button>
        </div>}
        {tourActive && tourPerson && <div className="genealogy-tour" role="group" aria-label="Путешествие по родословию">
          <button type="button" onClick={tourPrev} disabled={tourIndex === 0} aria-label="Предыдущий">←</button>
          <div><strong>{tourPerson.name.ru}</strong><span>Шаг {tourIndex + 1} из {goldenArray.length}</span></div>
          <button type="button" onClick={tourNext} disabled={tourIndex >= goldenArray.length - 1} aria-label="Следующий">→</button>
          <button type="button" onClick={() => { setTourIndex(-1); setSelected(tourPerson); }}>Подробнее</button>
          <button type="button" onClick={() => setTourIndex(-1)} aria-label="Закрыть тур">×</button>
        </div>}
      </div>
        <aside className="genealogy-chapters" aria-label="Разделы атласа">
          <strong>Семьи и ветви</strong>
          <a href="?atlas=svg&cluster=abraham-descendants#genealogy-tree">
            <SpatialIcon id="tent" x={0} y={0} size={26} color="currentColor" />
            <span>Семья Авраама<small>Бытие 12–25</small></span>
          </a>
          <a href="?atlas=svg&cluster=tribes-12#genealogy-tree">
            <SpatialIcon id="tribes" x={0} y={0} size={26} color="currentColor" />
            <span>Двенадцать колен<small>Бытие 49</small></span>
          </a>
          <a href="?atlas=svg&cluster=house-of-david#genealogy-tree">
            <SpatialIcon id="crown" x={0} y={0} size={26} color="currentColor" />
            <span>Дом Давида<small>1 Паралипоменон 3</small></span>
          </a>
        </aside>
      </div>
      <div className="genealogy-navigation" role="group" aria-label="Навигация по карте">
        <div>
          <button type="button" data-genealogy-zoom-in className="react-flow__controls-zoomin" aria-label="Приблизить"
            disabled={camera.zoom >= MAX_ZOOM} onClick={() => void rfInstance?.zoomIn({ duration: 0 })}>+</button>
          <button type="button" aria-label="Отдалить" disabled={camera.zoom <= MIN_ZOOM}
            onClick={() => void rfInstance?.zoomOut({ duration: 0 })}>−</button>
          <button type="button" data-genealogy-overview className="react-flow__controls-fitview" onClick={resetView}
            aria-label="Обзор древа" title="Обзор древа"><FitViewIcon /></button>
          <button type="button" className="genealogy-minimap-toggle" onClick={() => setShowMiniMap(v => !v)}
            title="Мини-карта" aria-label="Мини-карта" aria-expanded={showMiniMap}>⊞</button>
        </div>
          {eras && <select aria-label="Перейти к эпохе" value="" onChange={e => focusEra(e.target.value)}>
            <option value="" disabled>К эпохе…</option>
            {eras.map(era => <option key={era.id} value={era.id}>{era.name}</option>)}
          </select>}
      </div>
      <div className="genealogy-status">
        <div role="status" aria-atomic="true"><strong>{detailLabel}</strong><span>Показано {visibleCount} из {laidNodes.length}</span></div>
        <p>{detailLevel < 2 ? 'Пунктир — путь через скрытые персоны. Нажмите имя, чтобы раскрыть ветвь.' : 'Схема поколений: расстояния не обозначают годы.'}</p>
        {activeId && <button type="button" data-genealogy-focus-count onClick={() => { setActiveId(null); setSelected(null); setSelectedRelation(null); setRelationReturnFocusId(null); }}>
          Фокус: {visibleFocusCount} из {focusLineageIds?.size ?? 0} · Сбросить
        </button>}
      </div>
        </>
      )}
      <DetailPanel
        initialTarget={atlasMode === 'spatial' ? pathTarget : undefined}
        person={selected}
        persons={persons}
        relations={relations}
        covered={Boolean(selectedRelation)}
        onInspectRelation={(relation, step) => {
          const returnId = selected?.id ?? null;
          pathOpener.current = step ?? null;
          if (!step) setSelected(null);
          setRelationReturnFocusId(returnId);
          setSelectedRelation(relation);
        }}
        onNavigatePerson={personId => {
          const target = persons.find(person => person.id === personId);
          if (!target) return;
          spatialReturnFocusRef.current = null;
          setSelectedRelation(null);
          setRelationReturnFocusId(null);
          setActiveId(personId);
          setPathTarget(undefined);
          setSelected(target);
          if (atlasMode === 'spatial') {
            setSpatialNavTarget(prev => ({ id: personId, seq: (prev?.seq ?? 0) + 1 }));
          } else {
            focusPerson(personId, 1, 0);
          }
        }}
        onClose={() => {
          if (selected) setKeyboardTarget({ id: selected.id });
          setSelected(null);
        }}
      />
      <RelationshipInspector
        relation={selectedRelation}
        persons={persons}
        onClose={closeRelation}
      />
      {showSplit && <SplitView persons={persons} returnFocusTo={splitOpener.current} onClose={() => setShowSplit(false)} />}
    </div>
  );
}

export default function GenealogyTree(props: GenealogyTreeProps) {
  return (
    <GenealogyErrorBoundary>
      <GenealogyTreeContent {...props} />
    </GenealogyErrorBoundary>
  );
}
