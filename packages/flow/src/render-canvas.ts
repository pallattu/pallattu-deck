import {
  buildFlowAccessibleOutline,
  buildFlowEdgeAccessibleLabel,
  buildFlowNodeAccessibleLabel,
  buildFlowPortAccessibleLabel,
  buildFlowSvgDescription,
} from './accessibility.js';
import {
  detectSpecialDiagramKind,
  formatMissingFlowRendererMessage,
  hasSpecialDiagram,
  resolveFlowSpecialRenderer,
  type FlowSpecialRendererEntry,
} from './flow-registry.js';
import { getFlowNodeIconPaths } from './icons.js';
import { resolveCollapsedRoutingGraph } from './group-ops.js';
import {
  DEFAULT_NODE_HEIGHT,
  DEFAULT_NODE_WIDTH,
  computeGraphBounds,
  computeGroupBounds,
} from './layout.js';
import { resolvePortAnchor, routeAllFlowEdges } from './routing.js';
import {
  FLOW_EDGE_MARKER_TYPES,
  getEdgeMarkerSpec,
  getNodeShapePrimitives,
  resolveNodeSize,
  sanitizeFlowColor,
  strokeDashArrayForLineStyle,
} from './shapes.js';
import type {
  FlowEdge,
  FlowGitGraph,
  FlowGroup,
  FlowGroupBounds,
  FlowJourneyDiagram,
  FlowLayoutDirection,
  FlowLayoutMode,
  FlowNode,
  FlowNodeShape,
  FlowPacketDiagram,
  FlowPoint,
  FlowPortSide,
  FlowQuadrantDiagram,
  FlowRect,
  FlowSequenceDiagram,
  FlowTimelineDiagram,
  FlowTimingDiagram,
} from './types.js';
import type {
  FlowAlignmentGuide,
  FlowDependencyTrace,
  FlowMessages,
  FlowNodeSearchMatch,
  FlowTextDirection,
  FlowTheme,
  FlowViewport,
} from './ui-types.js';

export interface AlignmentSnapResult {
  dx: number;
  dy: number;
  guides: FlowAlignmentGuide[];
}

export interface DraftEdgePreview {
  sourceNodeId: string;
  sourcePortId?: string;
  start: FlowPoint;
  end: FlowPoint;
  valid: boolean;
}

export interface FlowRenderContext {
  nodes: readonly FlowNode[];
  edges: readonly FlowEdge[];
  groups: readonly FlowGroup[];
  sequence?: FlowSequenceDiagram;
  gitGraph?: FlowGitGraph;
  timeline?: FlowTimelineDiagram;
  journey?: FlowJourneyDiagram;
  packet?: FlowPacketDiagram;
  quadrant?: FlowQuadrantDiagram;
  timing?: FlowTimingDiagram;
  specialRenderer?: FlowSpecialRendererEntry;
  layoutMode?: FlowLayoutMode;
  direction: FlowLayoutDirection;
  theme: FlowTheme;
  dir: FlowTextDirection;
  editable: boolean;
  showGrid: boolean;
  gridSize: number;
  showMinimap: boolean;
  showTextView: boolean;
  showToolbar: boolean;
  showFullscreen: boolean;
  fullscreen: boolean;
  viewport: FlowViewport;
  viewportSize: { width: number; height: number };
  selectedNodeIds: ReadonlySet<string>;
  selectedEdgeIds: ReadonlySet<string>;
  canUndo: boolean;
  canRedo: boolean;
  messages: FlowMessages;
  guides: readonly FlowAlignmentGuide[];
  draftEdge: DraftEdgePreview | null;
  portCandidates: ReadonlyMap<string, 'valid' | 'invalid'>;
  pendingPortKey?: string | null;
  pendingReconnect?: { edgeId: string; endpoint: 'source' | 'target' } | null;
  marqueeRect: FlowRect | null;
  findPanelOpen?: boolean;
  searchQuery?: string;
  searchMatches?: readonly FlowNodeSearchMatch[];
  highlightedNodeIds?: ReadonlySet<string>;
  highlightedEdgeIds?: ReadonlySet<string>;
  activeTrace?: FlowDependencyTrace | null;
  hasSavedViewportBeforeSearch?: boolean;
  previewRects?: readonly FlowRect[];
}

export interface FlowDomHandles {
  svgIdPrefix: string;
  root: HTMLElement;
  toolbar: HTMLElement;
  viewport: HTMLElement;
  stage: HTMLElement;
  groupsLayer: HTMLElement;
  edgesSvg: SVGSVGElement;
  nodesLayer: HTMLElement;
  marqueeEl: HTMLElement;
  moveBar: HTMLElement;
  minimap: HTMLElement;
  findPanel: HTMLElement;
  textView: HTMLElement;
  srSummary: HTMLElement;
  liveRegion: HTMLElement;
}

let domInstanceCounter = 0;

export function portCandidateKey(nodeId: string, portId: string | undefined): string {
  return `${nodeId}::${portId ?? ''}`;
}

export function computeAlignmentGuides(
  movingNodeIds: ReadonlySet<string>,
  nodes: readonly FlowNode[],
  threshold = 6
): AlignmentSnapResult {
  const moving = nodes.filter((n) => movingNodeIds.has(n.id));
  const stationary = nodes.filter((n) => !movingNodeIds.has(n.id));
  if (moving.length === 0 || stationary.length === 0) {
    return { dx: 0, dy: 0, guides: [] };
  }

  let minMx = Infinity;
  let minMy = Infinity;
  let maxMx = -Infinity;
  let maxMy = -Infinity;
  for (const n of moving) {
    const { width: w, height: h } = resolveNodeSize(n, DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT);
    minMx = Math.min(minMx, n.x);
    minMy = Math.min(minMy, n.y);
    maxMx = Math.max(maxMx, n.x + w);
    maxMy = Math.max(maxMy, n.y + h);
  }
  const mCx = (minMx + maxMx) / 2;
  const mCy = (minMy + maxMy) / 2;
  const xAnchors = [minMx, mCx, maxMx];
  const yAnchors = [minMy, mCy, maxMy];

  let bestDx: number | null = null;
  let bestAbsDx = threshold + 0.001;
  let bestXTarget = 0;
  let bestXStationary: FlowRect | null = null;

  let bestDy: number | null = null;
  let bestAbsDy = threshold + 0.001;
  let bestYTarget = 0;
  let bestYStationary: FlowRect | null = null;

  for (const s of stationary) {
    const { width: sw, height: sh } = resolveNodeSize(s, DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT);
    const sRect: FlowRect = { x: s.x, y: s.y, width: sw, height: sh };
    const sxTargets = [s.x, s.x + sw / 2, s.x + sw];
    const syTargets = [s.y, s.y + sh / 2, s.y + sh];

    for (const ma of xAnchors) {
      for (const st of sxTargets) {
        const diff = st - ma;
        const absDiff = Math.abs(diff);
        if (absDiff <= threshold && absDiff < bestAbsDx) {
          bestAbsDx = absDiff;
          bestDx = diff;
          bestXTarget = st;
          bestXStationary = sRect;
        }
      }
    }

    for (const ma of yAnchors) {
      for (const st of syTargets) {
        const diff = st - ma;
        const absDiff = Math.abs(diff);
        if (absDiff <= threshold && absDiff < bestAbsDy) {
          bestAbsDy = absDiff;
          bestDy = diff;
          bestYTarget = st;
          bestYStationary = sRect;
        }
      }
    }
  }

  const guides: FlowAlignmentGuide[] = [];
  const dx = bestDx ?? 0;
  const dy = bestDy ?? 0;

  if (bestDx !== null && bestXStationary) {
    guides.push({
      orientation: 'vertical',
      position: bestXTarget,
      start: Math.min(minMy + dy, bestXStationary.y) - 16,
      end: Math.max(maxMy + dy, bestXStationary.y + bestXStationary.height) + 16,
    });
  }
  if (bestDy !== null && bestYStationary) {
    guides.push({
      orientation: 'horizontal',
      position: bestYTarget,
      start: Math.min(minMx + dx, bestYStationary.x) - 16,
      end: Math.max(maxMx + dx, bestYStationary.x + bestYStationary.width) + 16,
    });
  }

  return { dx, dy, guides };
}

function defaultSide(direction: FlowLayoutDirection, dir: 'in' | 'out'): FlowPortSide {
  if (direction === 'RL') return dir === 'out' ? 'left' : 'right';
  if (direction === 'TB') return dir === 'out' ? 'bottom' : 'top';
  if (direction === 'BT') return dir === 'out' ? 'top' : 'bottom';
  return dir === 'out' ? 'right' : 'left';
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgEl<K extends keyof SVGElementTagNameMap>(
  doc: Document,
  tag: K,
  attrs: Record<string, string | number> = {}
): SVGElementTagNameMap[K] {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export function createFlowDom(doc: Document): FlowDomHandles {
  domInstanceCounter += 1;
  const instanceNum = domInstanceCounter;

  const root = doc.createElement('div');
  root.className = 'pf-root';

  const toolbar = doc.createElement('div');
  toolbar.className = 'pf-toolbar';
  toolbar.setAttribute('role', 'toolbar');

  const viewport = doc.createElement('div');
  viewport.className = 'pf-viewport';
  viewport.tabIndex = 0;
  viewport.setAttribute('role', 'region');

  const stage = doc.createElement('div');
  stage.className = 'pf-stage';

  const groupsLayer = doc.createElement('div');
  groupsLayer.className = 'pf-groups-layer';

  const edgesSvg = createSvgEl(doc, 'svg', {
    class: 'pf-edges-svg',
    width: '1',
    height: '1',
  });

  const nodesLayer = doc.createElement('div');
  nodesLayer.className = 'pf-nodes-layer';

  stage.appendChild(groupsLayer);
  stage.appendChild(edgesSvg);
  stage.appendChild(nodesLayer);

  const marqueeEl = doc.createElement('div');
  marqueeEl.className = 'pf-marquee';
  marqueeEl.hidden = true;

  const moveBar = doc.createElement('div');
  moveBar.className = 'pf-node-controls';
  moveBar.setAttribute('role', 'group');
  moveBar.hidden = true;

  const minimap = doc.createElement('div');
  minimap.className = 'pf-minimap';

  const findPanel = doc.createElement('section');
  findPanel.className = 'pf-find-panel';
  findPanel.setAttribute('role', 'region');
  findPanel.hidden = true;

  const textView = doc.createElement('section');
  textView.className = 'pf-text-view';
  textView.setAttribute('role', 'region');
  textView.hidden = true;

  const srSummary = doc.createElement('div');
  srSummary.className = 'pf-sr-summary';
  srSummary.id = `pf-sr-${instanceNum}`;
  viewport.setAttribute('aria-describedby', srSummary.id);

  const liveRegion = doc.createElement('div');
  liveRegion.className = 'pf-sr-only';
  liveRegion.setAttribute('aria-live', 'polite');
  liveRegion.setAttribute('aria-atomic', 'true');

  viewport.appendChild(stage);
  viewport.appendChild(marqueeEl);
  viewport.appendChild(moveBar);
  viewport.appendChild(findPanel);
  viewport.appendChild(minimap);

  root.appendChild(toolbar);
  root.appendChild(viewport);
  root.appendChild(textView);
  root.appendChild(srSummary);
  root.appendChild(liveRegion);

  return {
    svgIdPrefix: `pf-m-${instanceNum}-`,
    root,
    toolbar,
    viewport,
    stage,
    groupsLayer,
    edgesSvg,
    nodesLayer,
    marqueeEl,
    moveBar,
    minimap,
    findPanel,
    textView,
    srSummary,
    liveRegion,
  };
}

function getActiveElementInRoot(root: HTMLElement): Element | null {
  const rootNode = typeof root.getRootNode === 'function' ? root.getRootNode() : root.ownerDocument;
  if (rootNode && 'activeElement' in rootNode) {
    return (rootNode as Document | ShadowRoot).activeElement;
  }
  return root.ownerDocument.activeElement;
}

function captureFocusKey(root: HTMLElement): string | null {
  const active = getActiveElementInRoot(root);
  if (!active || !root.contains(active)) {
    return null;
  }
  return active.getAttribute('data-pf-focus-key');
}

function restoreFocusKey(root: HTMLElement, key: string | null): void {
  if (!key) return;
  const escaped = key.replace(/"/g, '\\"');
  const candidate = root.querySelector(`[data-pf-focus-key="${escaped}"]`);
  if (
    candidate &&
    'focus' in candidate &&
    typeof (candidate as HTMLElement | SVGElement).focus === 'function' &&
    candidate !== getActiveElementInRoot(root)
  ) {
    (candidate as HTMLElement | SVGElement).focus({ preventScroll: true });
  }
}

function renderToolbar(doc: Document, dom: FlowDomHandles, ctx: FlowRenderContext): void {
  dom.toolbar.hidden = !ctx.showToolbar;
  if (!ctx.showToolbar) return;

  dom.toolbar.setAttribute('aria-label', ctx.messages.toolbarLabel);
  dom.toolbar.replaceChildren();

  const addButton = (
    parent: HTMLElement,
    action: string,
    label: string,
    disabled = false
  ): void => {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'pf-btn';
    btn.dataset.action = action;
    btn.dataset.pfFocusKey = `toolbar:${action}`;
    btn.textContent = label;
    btn.disabled = disabled;
    parent.appendChild(btn);
  };

  addButton(dom.toolbar, 'zoom-out', ctx.messages.zoomOut);
  const zoomLabel = doc.createElement('span');
  zoomLabel.className = 'pf-zoom-label';
  zoomLabel.textContent = `${Math.round(ctx.viewport.zoom * 100)}%`;
  dom.toolbar.appendChild(zoomLabel);
  addButton(dom.toolbar, 'zoom-in', ctx.messages.zoomIn);
  addButton(dom.toolbar, 'fit-view', ctx.messages.fitView);

  const spacer = doc.createElement('span');
  spacer.className = 'pf-toolbar-spacer';
  spacer.setAttribute('aria-hidden', 'true');
  dom.toolbar.appendChild(spacer);

  const isSpecialMode = hasSpecialDiagram(ctx);
  addButton(dom.toolbar, 'auto-layout', ctx.messages.autoLayout, !ctx.editable || isSpecialMode);
  addButton(dom.toolbar, 'undo', ctx.messages.undo, !ctx.editable || isSpecialMode || !ctx.canUndo);
  addButton(dom.toolbar, 'redo', ctx.messages.redo, !ctx.editable || isSpecialMode || !ctx.canRedo);
  addButton(dom.toolbar, 'export-svg', ctx.messages.exportSvg);

  const findBtn = doc.createElement('button');
  findBtn.type = 'button';
  findBtn.className = 'pf-btn pf-btn-icon';
  findBtn.dataset.action = 'toggle-find';
  findBtn.dataset.pfFocusKey = 'toolbar:toggle-find';
  findBtn.setAttribute('aria-pressed', ctx.findPanelOpen ? 'true' : 'false');
  findBtn.setAttribute('aria-expanded', ctx.findPanelOpen ? 'true' : 'false');
  findBtn.setAttribute('aria-label', ctx.messages.findButton);
  findBtn.title = ctx.messages.findButton;
  findBtn.disabled = isSpecialMode;
  const findSvg = createSvgEl(doc, 'svg', {
    viewBox: '0 0 14 14',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.5',
    'stroke-linecap': 'round',
    'aria-hidden': 'true',
  });
  findSvg.appendChild(createSvgEl(doc, 'circle', { cx: '6', cy: '6', r: '3.75' }));
  findSvg.appendChild(createSvgEl(doc, 'line', { x1: '8.8', y1: '8.8', x2: '12', y2: '12' }));
  findBtn.appendChild(findSvg);
  dom.toolbar.appendChild(findBtn);

  const tvBtn = doc.createElement('button');
  tvBtn.type = 'button';
  tvBtn.className = 'pf-btn pf-btn-icon';
  tvBtn.dataset.action = 'toggle-text-view';
  tvBtn.dataset.pfFocusKey = 'toolbar:toggle-text-view';
  tvBtn.setAttribute('aria-pressed', ctx.showTextView ? 'true' : 'false');
  tvBtn.setAttribute('aria-expanded', ctx.showTextView ? 'true' : 'false');
  tvBtn.setAttribute('aria-label', ctx.messages.textViewButton);
  tvBtn.title = ctx.messages.textViewButton;
  const tvSvg = createSvgEl(doc, 'svg', {
    viewBox: '0 0 14 14',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.5',
    'stroke-linecap': 'round',
    'aria-hidden': 'true',
  });
  tvSvg.appendChild(createSvgEl(doc, 'line', { x1: '2', y1: '3.5', x2: '12', y2: '3.5' }));
  tvSvg.appendChild(createSvgEl(doc, 'line', { x1: '2', y1: '7', x2: '12', y2: '7' }));
  tvSvg.appendChild(createSvgEl(doc, 'line', { x1: '2', y1: '10.5', x2: '9', y2: '10.5' }));
  tvBtn.appendChild(tvSvg);
  dom.toolbar.appendChild(tvBtn);

  const mmBtn = doc.createElement('button');
  mmBtn.type = 'button';
  mmBtn.className = 'pf-btn pf-btn-icon';
  mmBtn.dataset.action = 'toggle-minimap';
  mmBtn.dataset.pfFocusKey = 'toolbar:toggle-minimap';
  const mmLabel = ctx.showMinimap ? ctx.messages.hideMinimapButton : ctx.messages.showMinimapButton;
  mmBtn.setAttribute('aria-pressed', ctx.showMinimap ? 'true' : 'false');
  mmBtn.setAttribute('aria-label', mmLabel);
  mmBtn.title = mmLabel;
  const mmSvg = createSvgEl(doc, 'svg', {
    viewBox: '0 0 14 14',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.5',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  });
  mmSvg.appendChild(createSvgEl(doc, 'rect', { x: '1.5', y: '2', width: '11', height: '10', rx: '1.5' }));
  mmSvg.appendChild(createSvgEl(doc, 'rect', { x: '6.5', y: '6', width: '4.5', height: '4.2', rx: '0.8' }));
  mmBtn.appendChild(mmSvg);
  dom.toolbar.appendChild(mmBtn);

  if (ctx.showFullscreen) {
    const fsBtn = doc.createElement('button');
    fsBtn.type = 'button';
    fsBtn.className = 'pf-btn pf-btn-icon';
    fsBtn.dataset.action = 'toggle-fullscreen';
    fsBtn.dataset.pfFocusKey = 'toolbar:toggle-fullscreen';
    const fsLabel = ctx.fullscreen ? ctx.messages.exitFullscreen : ctx.messages.enterFullscreen;
    fsBtn.setAttribute('aria-pressed', ctx.fullscreen ? 'true' : 'false');
    fsBtn.setAttribute('aria-label', fsLabel);
    fsBtn.title = fsLabel;
    const iconSvg = createSvgEl(doc, 'svg', {
      viewBox: '0 0 14 14',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.6',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    });
    const d = ctx.fullscreen
      ? 'M 5 2 L 5 5 L 2 5 M 9 2 L 9 5 L 12 5 M 9 12 L 9 9 L 12 9 M 5 12 L 5 9 L 2 9'
      : 'M 2 5 L 2 2 L 5 2 M 9 2 L 12 2 L 12 5 M 12 9 L 12 12 L 9 12 M 5 12 L 2 12 L 2 9';
    iconSvg.appendChild(createSvgEl(doc, 'path', { d }));
    fsBtn.appendChild(iconSvg);
    dom.toolbar.appendChild(fsBtn);
  }
}

function renderMinimap(doc: Document, dom: FlowDomHandles, ctx: FlowRenderContext): void {
  dom.minimap.hidden = !ctx.showMinimap;
  if (!ctx.showMinimap) return;

  dom.minimap.setAttribute('role', 'region');
  dom.minimap.setAttribute('aria-label', ctx.messages.minimapLabel);

  const specialRenderer = ctx.specialRenderer ?? resolveFlowSpecialRenderer(ctx);
  const bounds = specialRenderer
    ? specialRenderer.computeBounds(ctx)
    : computeGraphBounds(ctx.nodes, ctx.groups, DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT, {
        layoutMode: ctx.layoutMode,
        direction: ctx.direction,
      });
  const pad = 40;
  const minX = bounds.x - pad;
  const minY = bounds.y - pad;
  const worldW = Math.max(240, bounds.width + pad * 2);
  const worldH = Math.max(160, bounds.height + pad * 2);

  dom.minimap.dataset.minX = String(minX);
  dom.minimap.dataset.minY = String(minY);
  dom.minimap.dataset.worldW = String(worldW);
  dom.minimap.dataset.worldH = String(worldH);

  const svg = createSvgEl(doc, 'svg', {
    viewBox: `${minX} ${minY} ${worldW} ${worldH}`,
    preserveAspectRatio: 'xMidYMid meet',
  });

  if (specialRenderer) {
    specialRenderer.renderMinimap(doc, svg, ctx);
  } else {
    for (const node of ctx.nodes) {
      const { width: nw, height: nh } = resolveNodeSize(node, DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT);
      svg.appendChild(
        createSvgEl(doc, 'rect', {
          class: 'pf-minimap-node',
          x: node.x,
          y: node.y,
          width: nw,
          height: nh,
          rx: 4,
          'data-selected': ctx.selectedNodeIds.has(node.id) ? 'true' : 'false',
        })
      );
    }
  }

  const vpW = Math.max(40, ctx.viewportSize.width) / Math.max(0.1, ctx.viewport.zoom);
  const vpH = Math.max(40, ctx.viewportSize.height) / Math.max(0.1, ctx.viewport.zoom);
  const vpX = -ctx.viewport.x / Math.max(0.1, ctx.viewport.zoom);
  const vpY = -ctx.viewport.y / Math.max(0.1, ctx.viewport.zoom);

  svg.appendChild(
    createSvgEl(doc, 'rect', {
      class: 'pf-minimap-viewport',
      x: vpX,
      y: vpY,
      width: vpW,
      height: vpH,
    })
  );

  dom.minimap.replaceChildren(svg);
}

function applyViewportTransform(dom: FlowDomHandles, ctx: FlowRenderContext): void {
  const scaledGrid = Math.max(8, ctx.gridSize * ctx.viewport.zoom);
  dom.viewport.style.backgroundSize = `${scaledGrid}px ${scaledGrid}px`;
  dom.viewport.style.backgroundPosition = `${ctx.viewport.x}px ${ctx.viewport.y}px`;
  dom.stage.style.transform = `translate(${ctx.viewport.x}px, ${ctx.viewport.y}px) scale(${ctx.viewport.zoom})`;
}

export function updateFlowViewport(dom: FlowDomHandles, ctx: FlowRenderContext): void {
  applyViewportTransform(dom, ctx);

  if (ctx.showToolbar) {
    const zoomLabel = dom.toolbar.querySelector('.pf-zoom-label');
    if (zoomLabel) {
      zoomLabel.textContent = `${Math.round(ctx.viewport.zoom * 100)}%`;
    }
  }

  dom.minimap.hidden = !ctx.showMinimap;
  if (!ctx.showMinimap) return;

  const vpRectEl = dom.minimap.querySelector('.pf-minimap-viewport');
  if (!vpRectEl) {
    renderMinimap(dom.root.ownerDocument, dom, ctx);
    return;
  }

  const safeZoom = Math.max(0.1, ctx.viewport.zoom);
  const vpW = Math.max(40, ctx.viewportSize.width) / safeZoom;
  const vpH = Math.max(40, ctx.viewportSize.height) / safeZoom;
  const vpX = -ctx.viewport.x / safeZoom;
  const vpY = -ctx.viewport.y / safeZoom;

  vpRectEl.setAttribute('x', String(vpX));
  vpRectEl.setAttribute('y', String(vpY));
  vpRectEl.setAttribute('width', String(vpW));
  vpRectEl.setAttribute('height', String(vpH));
}

function renderMoveBar(doc: Document, dom: FlowDomHandles, ctx: FlowRenderContext): void {
  const showControls =
    ctx.editable && !hasSpecialDiagram(ctx) && ctx.selectedNodeIds.size > 0;
  dom.moveBar.hidden = !showControls;
  if (!showControls) {
    dom.moveBar.replaceChildren();
    return;
  }

  dom.moveBar.setAttribute('aria-label', ctx.messages.moveSelectionLabel);
  dom.moveBar.replaceChildren();

  const nodeById = new Map(ctx.nodes.map((n) => [n.id, n]));
  const allLocked = [...ctx.selectedNodeIds].every((id) => nodeById.get(id)?.locked);

  const dirs: Array<{
    dir: 'left' | 'up' | 'down' | 'right';
    label: string;
    path: string;
  }> = [
    { dir: 'left', label: ctx.messages.moveLeft, path: 'M 9 3 L 4 7 L 9 11' },
    { dir: 'up', label: ctx.messages.moveUp, path: 'M 3 9 L 7 4 L 11 9' },
    { dir: 'down', label: ctx.messages.moveDown, path: 'M 3 5 L 7 10 L 11 5' },
    { dir: 'right', label: ctx.messages.moveRight, path: 'M 5 3 L 10 7 L 5 11' },
  ];

  for (const item of dirs) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'pf-btn pf-btn-icon';
    btn.dataset.moveDir = item.dir;
    btn.dataset.pfFocusKey = `move:${item.dir}`;
    btn.disabled = allLocked;
    btn.setAttribute('aria-label', item.label);
    btn.title = item.label;
    const svg = createSvgEl(doc, 'svg', {
      viewBox: '0 0 14 14',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.6',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    });
    svg.appendChild(createSvgEl(doc, 'path', { d: item.path }));
    btn.appendChild(svg);
    dom.moveBar.appendChild(btn);
  }
}

function renderTextView(doc: Document, dom: FlowDomHandles, ctx: FlowRenderContext): void {
  dom.srSummary.textContent = buildFlowSvgDescription(ctx, {
    direction: ctx.direction,
    messages: ctx.messages,
  });

  dom.textView.hidden = !ctx.showTextView;
  if (!ctx.showTextView) {
    dom.textView.replaceChildren();
    return;
  }

  dom.textView.setAttribute('aria-label', ctx.messages.textViewLabel);
  dom.textView.replaceChildren();

  const outline = buildFlowAccessibleOutline(ctx, {
    direction: ctx.direction,
    messages: ctx.messages,
  });

  const summaryEl = doc.createElement('p');
  summaryEl.className = 'pf-text-summary';
  summaryEl.textContent = outline.summary;
  dom.textView.appendChild(summaryEl);

  if (outline.kind === 'flow') {
    if (outline.nodes.length > 0) {
      const h = doc.createElement('h3');
      h.className = 'pf-text-heading';
      h.textContent = ctx.messages.nodesHeading;
      dom.textView.appendChild(h);

      const ul = doc.createElement('ul');
      ul.className = 'pf-text-list';
      for (const item of outline.nodes) {
        const li = doc.createElement('li');
        li.className = 'pf-text-item';
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'pf-text-link';
        btn.dataset.pfOutlineNode = item.id;
        btn.dataset.pfFocusKey = `outline-node:${item.id}`;
        btn.setAttribute('aria-pressed', ctx.selectedNodeIds.has(item.id) ? 'true' : 'false');
        btn.textContent = item.accessibleLabel;
        li.appendChild(btn);

        if (item.ports.length > 0) {
          const portUl = doc.createElement('ul');
          portUl.className = 'pf-text-sublist';
          for (const portText of item.ports) {
            const pLi = doc.createElement('li');
            pLi.textContent = portText;
            portUl.appendChild(pLi);
          }
          li.appendChild(portUl);
        }
        ul.appendChild(li);
      }
      dom.textView.appendChild(ul);
    }

    if (outline.edges.length > 0) {
      const h = doc.createElement('h3');
      h.className = 'pf-text-heading';
      h.textContent = ctx.messages.connectionsHeading;
      dom.textView.appendChild(h);

      const ol = doc.createElement('ol');
      ol.className = 'pf-text-list';
      for (const edge of outline.edges) {
        const li = doc.createElement('li');
        li.className = 'pf-text-item';
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'pf-text-link';
        btn.dataset.pfOutlineEdge = edge.id;
        btn.dataset.pfFocusKey = `outline-edge:${edge.id}`;
        btn.setAttribute('aria-pressed', ctx.selectedEdgeIds.has(edge.id) ? 'true' : 'false');
        btn.textContent = edge.label;
        li.appendChild(btn);
        ol.appendChild(li);
      }
      dom.textView.appendChild(ol);
    }

    if (outline.groups.length > 0) {
      const h = doc.createElement('h3');
      h.className = 'pf-text-heading';
      h.textContent = ctx.messages.groupsHeading;
      dom.textView.appendChild(h);

      const ul = doc.createElement('ul');
      ul.className = 'pf-text-list';
      for (const group of outline.groups) {
        const li = doc.createElement('li');
        li.className = 'pf-text-item';
        li.textContent = `${group.label} (${group.nodeIds.length} nodes)`;
        ul.appendChild(li);
      }
      dom.textView.appendChild(ul);
    }
    return;
  }

  for (const sec of outline.sections) {
    if (sec.items.length === 0) continue;
    const h = doc.createElement('h3');
    h.className = 'pf-text-heading';
    h.textContent = sec.title;
    dom.textView.appendChild(h);

    const list = doc.createElement(sec.ordered ? 'ol' : 'ul');
    list.className = 'pf-text-list';
    for (const itemText of sec.items) {
      const li = doc.createElement('li');
      li.className = 'pf-text-item';
      li.tabIndex = 0;
      li.textContent = itemText;
      list.appendChild(li);
    }
    dom.textView.appendChild(list);
  }
}

function renderGroupsLayer(doc: Document, dom: FlowDomHandles, ctx: FlowRenderContext): FlowGroupBounds[] {
  dom.groupsLayer.replaceChildren();
  const groupBounds = hasSpecialDiagram(ctx)
    ? []
    : computeGroupBounds(ctx.nodes, ctx.groups, DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT, {
        layoutMode: ctx.layoutMode,
        direction: ctx.direction,
      });
  for (const gb of groupBounds) {
    const groupEl = doc.createElement('div');
    groupEl.className = 'pf-group';
    groupEl.dataset.groupId = gb.groupId;
    if (gb.variant) {
      groupEl.dataset.variant = gb.variant;
    }
    if (ctx.layoutMode === 'swimlane') {
      groupEl.dataset.lane = 'true';
    }
    if (gb.collapsed) {
      groupEl.dataset.collapsed = 'true';
    }
    groupEl.style.left = `${gb.x}px`;
    groupEl.style.top = `${gb.y}px`;
    groupEl.style.width = `${gb.width}px`;
    groupEl.style.height = `${gb.height}px`;

    const labelEl = doc.createElement('span');
    labelEl.className = 'pf-group-label';
    labelEl.textContent = gb.collapsed ? `${gb.label} (${gb.nodeIds.length})` : gb.label;

    const collapseBtn = doc.createElement('button');
    collapseBtn.type = 'button';
    collapseBtn.className = 'pf-group-collapse-btn';
    collapseBtn.dataset.groupCollapse = gb.groupId;
    collapseBtn.dataset.pfFocusKey = `group-collapse:${gb.groupId}`;
    collapseBtn.setAttribute('aria-expanded', gb.collapsed ? 'false' : 'true');
    collapseBtn.setAttribute(
      'aria-label',
      (gb.collapsed ? ctx.messages.expandGroupLabel : ctx.messages.collapseGroupLabel).replace(
        '{label}',
        gb.label
      )
    );
    collapseBtn.textContent = gb.collapsed ? '+' : '−';

    groupEl.append(labelEl, collapseBtn);
    dom.groupsLayer.appendChild(groupEl);
  }
  return groupBounds;
}

function ensureEdgeMarkerDefs(doc: Document, dom: FlowDomHandles): SVGDefsElement {
  const existing = dom.edgesSvg.querySelector('defs');
  if (existing) {
    return existing;
  }
  const defs = createSvgEl(doc, 'defs');
  const appendMarkerSet = (idSuffix: string, strokeColor: string): void => {
    for (const kind of FLOW_EDGE_MARKER_TYPES) {
      const spec = getEdgeMarkerSpec(kind);
      const markerEl = createSvgEl(doc, 'marker', {
        id: `${dom.svgIdPrefix}${idSuffix}${kind}`,
        viewBox: '0 0 10 10',
        refX: spec.refX,
        refY: spec.refY,
        markerWidth: spec.markerWidth,
        markerHeight: spec.markerHeight,
        orient: 'auto-start-reverse',
      });
      for (const prim of spec.primitives) {
        const fill =
          prim.fillMode === 'stroke'
            ? strokeColor
            : prim.fillMode === 'bg'
              ? 'var(--pf-bg)'
              : 'none';
        const attrs: Record<string, string | number> = {
          ...prim.attrs,
          fill,
        };
        if (prim.strokeMode === 'stroke') attrs.stroke = strokeColor;
        if (prim.strokeWidth !== undefined) attrs['stroke-width'] = prim.strokeWidth;
        markerEl.appendChild(createSvgEl(doc, prim.tag, attrs));
      }
      defs.appendChild(markerEl);
    }
  };
  appendMarkerSet('', 'var(--pf-edge-stroke)');
  appendMarkerSet('sel-', 'var(--pf-edge-selected)');
  dom.edgesSvg.appendChild(defs);
  return defs;
}

function renderEdgesAndGuides(
  doc: Document,
  dom: FlowDomHandles,
  ctx: FlowRenderContext,
  nodeById: ReadonlyMap<string, FlowNode>,
  routingNodes: readonly FlowNode[] = ctx.nodes,
  routingEdges: readonly FlowEdge[] = ctx.edges
): void {
  const defs = ensureEdgeMarkerDefs(doc, dom);
  dom.edgesSvg.replaceChildren(defs);

  const renderEdgePillLabel = (
    g: SVGGElement,
    text: string,
    pos: FlowPoint,
    extraClass?: string
  ): void => {
    const textWidth = Math.max(24, text.length * 7 + 12);
    g.appendChild(
      createSvgEl(doc, 'rect', {
        class: extraClass ? `pf-edge-label-bg ${extraClass}` : 'pf-edge-label-bg',
        x: pos.x - textWidth / 2,
        y: pos.y - 10,
        width: textWidth,
        height: 20,
        rx: 4,
      })
    );
    const labelEl = createSvgEl(doc, 'text', {
      class: 'pf-edge-label',
      x: pos.x,
      y: pos.y,
    });
    labelEl.textContent = text;
    g.appendChild(labelEl);
  };

  const routed = routeAllFlowEdges(routingNodes, routingEdges, { direction: ctx.direction });
  const edgeById = new Map(routingEdges.map((e) => [e.id, e]));
  const hasActiveHighlights =
    (ctx.highlightedNodeIds?.size ?? 0) > 0 || (ctx.highlightedEdgeIds?.size ?? 0) > 0;
  for (const r of routed) {
    const edge = edgeById.get(r.edgeId);
    const selected = ctx.selectedEdgeIds.has(r.edgeId);
    const highlighted = Boolean(ctx.highlightedEdgeIds?.has(r.edgeId));
    const dimmed = hasActiveHighlights && !highlighted && !selected;
    const lineStyle = edge?.lineStyle ?? 'solid';
    const strokeWidth = edge?.strokeWidth ?? 'normal';
    const markerStart = edge?.markerStart ?? 'none';
    const markerEnd = edge?.markerEnd ?? 'arrow';
    const edgeAriaLabel = edge
      ? buildFlowEdgeAccessibleLabel(edge, nodeById)
      : `Connection ${r.edgeId}`;
    const g = createSvgEl(doc, 'g', {
      class: 'pf-edge-group',
      tabindex: '0',
      role: 'button',
      'aria-pressed': selected ? 'true' : 'false',
      'aria-label': edgeAriaLabel,
      'data-edge-id': r.edgeId,
      'data-pf-focus-key': `edge:${r.edgeId}`,
      'data-selected': selected ? 'true' : 'false',
      ...(highlighted ? { 'data-highlighted': 'true' } : {}),
      ...(dimmed ? { 'data-dimmed': 'true' } : {}),
      'data-animated': edge?.animated ? 'true' : 'false',
      'data-line-style': lineStyle,
      'data-stroke-width': strokeWidth,
      'data-marker-start': markerStart,
      'data-marker-end': markerEnd,
    });

    g.appendChild(
      createSvgEl(doc, 'path', {
        class: 'pf-edge-hit',
        d: r.svgPath,
        'data-edge-id': r.edgeId,
      })
    );
    const pathAttrs: Record<string, string | number> = {
      class: 'pf-edge-path',
      d: r.svgPath,
    };
    const dashArray = !edge?.animated ? strokeDashArrayForLineStyle(lineStyle) : undefined;
    if (dashArray) pathAttrs['stroke-dasharray'] = dashArray;
    const selPrefix = selected ? 'sel-' : '';
    if (markerStart !== 'none') {
      pathAttrs['marker-start'] = `url(#${dom.svgIdPrefix}${selPrefix}${markerStart})`;
    }
    if (markerEnd !== 'none') {
      pathAttrs['marker-end'] = `url(#${dom.svgIdPrefix}${selPrefix}${markerEnd})`;
    }
    g.appendChild(createSvgEl(doc, 'path', pathAttrs));

    if (edge?.label) {
      renderEdgePillLabel(g, edge.label, r.labelPosition);
    }
    if (edge?.sourceLabel && r.sourceLabelPosition) {
      renderEdgePillLabel(g, edge.sourceLabel, r.sourceLabelPosition, 'pf-edge-end-label-bg');
    }
    if (edge?.targetLabel && r.targetLabelPosition) {
      renderEdgePillLabel(g, edge.targetLabel, r.targetLabelPosition, 'pf-edge-end-label-bg');
    }

    dom.edgesSvg.appendChild(g);
  }

  if (ctx.editable && ctx.selectedEdgeIds.size === 1 && ctx.selectedNodeIds.size === 0) {
    const selEdgeId = [...ctx.selectedEdgeIds][0]!;
    const selRouted = routed.find((r) => r.edgeId === selEdgeId);
    const selEdge = edgeById.get(selEdgeId);
    if (selRouted && selEdge) {
      const edgeDesc = selEdge.label || selEdge.id;
      const appendHandle = (
        endpoint: 'source' | 'target',
        pt: FlowPoint,
        ariaLabel: string
      ): void => {
        const isPending =
          ctx.pendingReconnect?.edgeId === selEdgeId &&
          ctx.pendingReconnect.endpoint === endpoint;
        const handle = createSvgEl(doc, 'circle', {
          class: 'pf-edge-handle',
          cx: pt.x,
          cy: pt.y,
          r: 6,
          tabindex: '0',
          role: 'button',
          'aria-label': ariaLabel,
          'aria-pressed': isPending ? 'true' : 'false',
          'data-edge-id': selEdgeId,
          'data-endpoint': endpoint,
          'data-pf-focus-key': `edge-handle:${selEdgeId}:${endpoint}`,
          ...(isPending ? { 'data-pending': 'true' } : {}),
        });
        dom.edgesSvg.appendChild(handle);
      };
      appendHandle(
        'source',
        selRouted.source,
        ctx.messages.reconnectSourceHandle.replace('{label}', edgeDesc)
      );
      appendHandle(
        'target',
        selRouted.target,
        ctx.messages.reconnectTargetHandle.replace('{label}', edgeDesc)
      );

      const waypoints = selEdge.waypoints ?? [];
      for (let wi = 0; wi < waypoints.length; wi++) {
        const wp = waypoints[wi]!;
        dom.edgesSvg.appendChild(
          createSvgEl(doc, 'circle', {
            class: 'pf-edge-waypoint',
            cx: wp.x,
            cy: wp.y,
            r: 5.5,
            tabindex: '0',
            role: 'button',
            'aria-label': ctx.messages.waypointHandleLabel
              .replace('{index}', String(wi + 1))
              .replace('{label}', edgeDesc),
            'data-edge-id': selEdgeId,
            'data-waypoint-index': wi,
            'data-pf-focus-key': `edge-wp:${selEdgeId}:${wi}`,
          })
        );
      }

      const addPt: FlowPoint = selEdge.label
        ? { x: selRouted.labelPosition.x, y: selRouted.labelPosition.y + 20 }
        : selRouted.labelPosition;
      dom.edgesSvg.appendChild(
        createSvgEl(doc, 'circle', {
          class: 'pf-edge-waypoint-add',
          cx: addPt.x,
          cy: addPt.y,
          r: 5,
          tabindex: '0',
          role: 'button',
          'aria-label': ctx.messages.addWaypointHandle.replace('{label}', edgeDesc),
          'data-edge-id': selEdgeId,
          'data-waypoint-add': 'true',
          'data-pf-focus-key': `edge-wp-add:${selEdgeId}`,
        })
      );
    }
  }

  for (const guide of ctx.guides) {
    dom.edgesSvg.appendChild(
      createSvgEl(doc, 'line', {
        class: 'pf-guide-line',
        'data-guide-orientation': guide.orientation,
        x1: guide.orientation === 'vertical' ? guide.position : guide.start,
        y1: guide.orientation === 'vertical' ? guide.start : guide.position,
        x2: guide.orientation === 'vertical' ? guide.position : guide.end,
        y2: guide.orientation === 'vertical' ? guide.end : guide.position,
      })
    );
  }

  if (ctx.draftEdge) {
    const dx = Math.max(40, Math.abs(ctx.draftEdge.end.x - ctx.draftEdge.start.x) * 0.5);
    const d = `M ${ctx.draftEdge.start.x} ${ctx.draftEdge.start.y} C ${ctx.draftEdge.start.x + dx} ${ctx.draftEdge.start.y}, ${ctx.draftEdge.end.x - dx} ${ctx.draftEdge.end.y}, ${ctx.draftEdge.end.x} ${ctx.draftEdge.end.y}`;
    dom.edgesSvg.appendChild(
      createSvgEl(doc, 'path', {
        class: 'pf-draft-edge',
        d,
        'data-valid': ctx.draftEdge.valid ? 'true' : 'false',
      })
    );
  }

  for (const rect of ctx.previewRects ?? []) {
    dom.edgesSvg.appendChild(
      createSvgEl(doc, 'rect', {
        class: 'pf-preview-box',
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        rx: 6,
      })
    );
  }
}

export function updateFlowDragFrame(
  dom: FlowDomHandles,
  ctx: FlowRenderContext,
  movedNodeIds: ReadonlySet<string>
): void {
  if (hasSpecialDiagram(ctx)) {
    renderFlowCanvas(dom, ctx);
    return;
  }

  const doc = dom.root.ownerDocument;
  const nodeById = new Map(ctx.nodes.map((n) => [n.id, n]));

  for (const nodeId of movedNodeIds) {
    const node = nodeById.get(nodeId);
    if (!node) {
      renderFlowCanvas(dom, ctx);
      return;
    }
    const escaped = nodeId.replace(/"/g, '\\"');
    const wrapper = dom.nodesLayer.querySelector<HTMLElement>(`.pf-node-wrapper[data-node-group="${escaped}"]`);
    const card = wrapper?.querySelector<HTMLElement>(`.pf-node[data-node-id="${escaped}"]`);
    if (!wrapper || !card) {
      renderFlowCanvas(dom, ctx);
      return;
    }
    card.style.left = `${node.x}px`;
    card.style.top = `${node.y}px`;
    for (const port of node.ports ?? []) {
      const escapedPort = port.id.replace(/"/g, '\\"');
      const portEl = wrapper.querySelector<HTMLElement>(`.pf-port[data-port-id="${escapedPort}"]`);
      if (!portEl) continue;
      const anchor = resolvePortAnchor(
        node,
        port.id,
        defaultSide(ctx.direction, port.direction),
        DEFAULT_NODE_WIDTH,
        DEFAULT_NODE_HEIGHT,
        ctx.direction
      );
      portEl.style.left = `${anchor.x}px`;
      portEl.style.top = `${anchor.y}px`;
    }
  }

  if (ctx.groups.length > 0) {
    renderGroupsLayer(doc, dom, ctx);
  }
  renderEdgesAndGuides(doc, dom, ctx, nodeById);
  renderMinimap(doc, dom, ctx);
}

export function renderFlowCanvas(dom: FlowDomHandles, ctx: FlowRenderContext): void {
  const doc = dom.root.ownerDocument;
  const focusKey = captureFocusKey(dom.root);

  dom.root.dataset.theme = ctx.theme;
  dom.root.dataset.fullscreen = ctx.fullscreen ? 'true' : 'false';
  dom.root.dir = ctx.dir;
  dom.viewport.setAttribute('aria-label', ctx.messages.canvasRegion);
  dom.viewport.dataset.pfGrid = ctx.showGrid ? 'true' : 'false';

  applyViewportTransform(dom, ctx);

  renderToolbar(doc, dom, ctx);

  const groupBounds = renderGroupsLayer(doc, dom, ctx);

  if (hasSpecialDiagram(ctx)) {
    const defs = ensureEdgeMarkerDefs(doc, dom);
    dom.edgesSvg.replaceChildren(defs);
    dom.nodesLayer.replaceChildren();
    dom.marqueeEl.hidden = true;
    const renderer = ctx.specialRenderer ?? resolveFlowSpecialRenderer(ctx);
    if (renderer) {
      renderer.renderCanvas(doc, dom.edgesSvg, ctx, dom.svgIdPrefix);
    } else {
      const kind = detectSpecialDiagramKind(ctx) ?? 'special';
      const msgEl = createSvgEl(doc, 'text', {
        class: 'pf-seq-text',
        x: 24,
        y: 36,
      });
      msgEl.textContent = formatMissingFlowRendererMessage(kind);
      dom.edgesSvg.appendChild(msgEl);
    }
    renderMinimap(doc, dom, ctx);
    renderMoveBar(doc, dom, ctx);
    renderTextView(doc, dom, ctx);
    restoreFocusKey(dom.root, focusKey);
    return;
  }

  const collapsedRouting = resolveCollapsedRoutingGraph(ctx.nodes, ctx.edges, ctx.groups, groupBounds);
  const nodeById = new Map(ctx.nodes.map((n) => [n.id, n]));
  renderEdgesAndGuides(
    doc,
    dom,
    ctx,
    nodeById,
    collapsedRouting.routingNodes,
    collapsedRouting.visibleEdges
  );

  // Nodes & Ports
  dom.nodesLayer.replaceChildren();
  const vectorShapes = new Set<FlowNodeShape>([
    'diamond',
    'hexagon',
    'cylinder',
    'circle',
    'package',
    'interactionFrame',
    'sendSignal',
    'acceptEvent',
    'syncBar',
  ]);
  const hasActiveNodeHighlight =
    (ctx.highlightedNodeIds?.size ?? 0) > 0 || (ctx.highlightedEdgeIds?.size ?? 0) > 0;
  for (const node of collapsedRouting.visibleNodes) {
    const { width: nw, height: nh } = resolveNodeSize(node, DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT);
    const selected = ctx.selectedNodeIds.has(node.id);
    const highlighted = Boolean(ctx.highlightedNodeIds?.has(node.id));
    const dimmed = hasActiveNodeHighlight && !highlighted && !selected;
    const shape: FlowNodeShape = node.shape ?? 'rounded';
    const accentColor = sanitizeFlowColor(node.color);

    const card = doc.createElement('div');
    card.className = 'pf-node';
    card.tabIndex = 0;
    card.dataset.nodeId = node.id;
    card.dataset.pfFocusKey = `node:${node.id}`;
    card.dataset.selected = selected ? 'true' : 'false';
    if (highlighted) card.dataset.highlighted = 'true';
    if (dimmed) card.dataset.dimmed = 'true';
    card.dataset.locked = node.locked ? 'true' : 'false';
    card.dataset.shape = shape;
    if (node.icon) {
      card.dataset.icon = node.icon;
    }
    if (
      node.type === 'start_event' ||
      node.type === 'intermediate_event' ||
      node.type === 'timer_event' ||
      node.type === 'message_event' ||
      node.type === 'end_event' ||
      node.type === 'error_end' ||
      node.type === 'xor_gateway' ||
      node.type === 'and_gateway' ||
      node.type === 'or_gateway' ||
      node.type === 'user_task' ||
      node.type === 'service_task' ||
      node.type === 'script_task' ||
      node.type === 'task'
    ) {
      card.dataset.bpmn = node.type;
    }
    if (node.type?.startsWith('activity_')) {
      card.dataset.umlActivity = node.type;
    }
    if (shape === 'object' || node.type === 'uml_object') {
      card.dataset.umlObject = 'true';
    }
    if (
      node.type === 'uml_component' ||
      node.type === 'uml_interface' ||
      node.type === 'uml_artifact' ||
      node.type === 'uml_database'
    ) {
      card.dataset.umlComponent = node.type;
    }
    if (node.type?.startsWith('uml_composite_')) {
      card.dataset.umlComposite = node.type;
    }
    if (node.type?.startsWith('uml_profile_')) {
      card.dataset.umlProfile = node.type;
    }
    if (accentColor) {
      card.dataset.hasColor = 'true';
      card.style.setProperty('--pf-node-accent', accentColor);
    }
    card.setAttribute('role', 'button');
    card.setAttribute('aria-roledescription', ctx.messages.nodeAriaRoleDescription);
    card.setAttribute('aria-pressed', selected ? 'true' : 'false');
    card.setAttribute('aria-label', buildFlowNodeAccessibleLabel(node, ctx.messages));
    const isActivityControlGlyph =
      shape === 'syncBar' ||
      node.type === 'activity_initial' ||
      node.type === 'activity_final' ||
      node.type === 'activity_flow_final';
    if (isActivityControlGlyph) {
      card.title = node.label;
    }
    card.style.left = `${node.x}px`;
    card.style.top = `${node.y}px`;
    card.style.width = `${nw}px`;
    card.style.height = `${nh}px`;

    if (vectorShapes.has(shape)) {
      const shapeSvg = createSvgEl(doc, 'svg', {
        class: 'pf-node-shape-svg',
        viewBox: `0 0 ${nw} ${nh}`,
        'aria-hidden': 'true',
      });
      for (const prim of getNodeShapePrimitives(shape, 0, 0, nw, nh)) {
        shapeSvg.appendChild(
          createSvgEl(doc, prim.tag, {
            class: 'pf-shape-prim',
            'data-role': prim.role,
            ...prim.attrs,
          })
        );
      }
      if (
        shape === 'circle' &&
        (node.type === 'intermediate_event' ||
          node.type === 'timer_event' ||
          node.type === 'message_event')
      ) {
        const r = Math.max(8, Math.min(nw, nh) / 2 - 5);
        shapeSvg.appendChild(
          createSvgEl(doc, 'circle', {
            class: 'pf-shape-prim pf-bpmn-inner-ring',
            'data-role': 'inner-ring',
            cx: nw / 2,
            cy: nh / 2,
            r,
          })
        );
      } else if (shape === 'circle' && node.type === 'activity_initial') {
        shapeSvg.appendChild(
          createSvgEl(doc, 'circle', {
            class: 'pf-activity-solid',
            'data-role': 'activity-solid',
            cx: nw / 2,
            cy: nh / 2,
            r: Math.max(6, Math.min(nw, nh) / 2 - 4),
          })
        );
      } else if (shape === 'circle' && node.type === 'activity_final') {
        shapeSvg.appendChild(
          createSvgEl(doc, 'circle', {
            class: 'pf-activity-solid',
            'data-role': 'activity-solid',
            cx: nw / 2,
            cy: nh / 2,
            r: Math.max(5, Math.min(nw, nh) / 2 - 7),
          })
        );
      } else if (shape === 'circle' && node.type === 'activity_flow_final') {
        const r = Math.max(6, Math.min(nw, nh) / 2 - 2);
        const d = r * 0.65;
        const cx = nw / 2;
        const cy = nh / 2;
        shapeSvg.appendChild(
          createSvgEl(doc, 'line', {
            class: 'pf-shape-prim pf-activity-cross',
            x1: cx - d,
            y1: cy - d,
            x2: cx + d,
            y2: cy + d,
          })
        );
        shapeSvg.appendChild(
          createSvgEl(doc, 'line', {
            class: 'pf-shape-prim pf-activity-cross',
            x1: cx + d,
            y1: cy - d,
            x2: cx - d,
            y2: cy + d,
          })
        );
      }
      card.appendChild(shapeSvg);
    }

    if (isActivityControlGlyph) {
      // Glyph-only control nodes keep card clean while preserving aria-label and ports.
    } else if (shape === 'entity') {
      const header = doc.createElement('div');
      header.className = 'pf-entity-header';
      const titleEl = doc.createElement('div');
      titleEl.className = 'pf-node-title';
      titleEl.textContent = node.label;
      header.appendChild(titleEl);
      if (node.type) {
        const typeBadge = doc.createElement('span');
        typeBadge.className = 'pf-node-type';
        typeBadge.textContent = node.type;
        header.appendChild(typeBadge);
      }
      card.appendChild(header);

      const fieldsList = doc.createElement('div');
      fieldsList.className = 'pf-entity-fields';
      for (const field of node.fields ?? []) {
        const row = doc.createElement('div');
        row.className = 'pf-entity-field-row';
        const left = doc.createElement('span');
        left.className = 'pf-entity-field-left';
        if (field.key) {
          const keyBadge = doc.createElement('span');
          keyBadge.className = 'pf-entity-key';
          keyBadge.textContent = field.key;
          left.appendChild(keyBadge);
        }
        const nameSpan = doc.createElement('span');
        nameSpan.className = 'pf-entity-name';
        nameSpan.textContent = field.name;
        left.appendChild(nameSpan);
        row.appendChild(left);

        if (field.type) {
          const typeSpan = doc.createElement('span');
          typeSpan.className = 'pf-entity-type';
          typeSpan.textContent = field.nullable ? `${field.type}?` : field.type;
          row.appendChild(typeSpan);
        }
        fieldsList.appendChild(row);
      }
      card.appendChild(fieldsList);
    } else if (shape === 'class') {
      const header = doc.createElement('div');
      header.className = 'pf-class-header';
      if (node.stereotype) {
        const stereoEl = doc.createElement('div');
        stereoEl.className = 'pf-class-stereotype';
        stereoEl.textContent = `<<${node.stereotype}>>`;
        header.appendChild(stereoEl);
      }
      const titleEl = doc.createElement('div');
      titleEl.className = 'pf-node-title';
      titleEl.textContent = node.label;
      header.appendChild(titleEl);
      card.appendChild(header);

      const renderMemberList = (
        members: NonNullable<FlowNode['attributes']>,
        isMethod: boolean
      ): void => {
        if (members.length === 0) return;
        const section = doc.createElement('div');
        section.className = 'pf-class-section';
        for (const mem of members) {
          const row = doc.createElement('div');
          row.className = 'pf-class-member';
          if (mem.static) row.dataset.static = 'true';
          const vis = doc.createElement('span');
          vis.className = 'pf-class-vis';
          vis.textContent = mem.visibility ?? '+';
          row.appendChild(vis);

          const nameSpan = doc.createElement('span');
          nameSpan.className = 'pf-class-member-name';
          const sig = isMethod ? `${mem.name}(${mem.params ?? ''})` : mem.name;
          nameSpan.textContent = mem.type ? `${sig}: ${mem.type}` : sig;
          row.appendChild(nameSpan);
          section.appendChild(row);
        }
        card.appendChild(section);
      };

      renderMemberList(node.attributes ?? [], false);
      renderMemberList(node.methods ?? [], true);
    } else if (shape === 'object') {
      const header = doc.createElement('div');
      header.className = 'pf-object-header';
      if (node.stereotype) {
        const stereoEl = doc.createElement('div');
        stereoEl.className = 'pf-class-stereotype';
        stereoEl.textContent = `<<${node.stereotype}>>`;
        header.appendChild(stereoEl);
      }
      const titleEl = doc.createElement('div');
      titleEl.className = 'pf-node-title pf-object-title';
      titleEl.textContent = node.label;
      header.appendChild(titleEl);
      card.appendChild(header);

      const slots = node.slots ?? [];
      if (slots.length > 0) {
        const section = doc.createElement('div');
        section.className = 'pf-object-section';
        for (const slot of slots) {
          const row = doc.createElement('div');
          row.className = 'pf-object-slot';
          const nameSpan = doc.createElement('span');
          nameSpan.className = 'pf-object-slot-name';
          nameSpan.textContent = slot.type ? `${slot.name}: ${slot.type} = ` : `${slot.name} = `;
          const valSpan = doc.createElement('span');
          valSpan.className = 'pf-object-slot-value';
          valSpan.textContent = slot.value;
          row.appendChild(nameSpan);
          row.appendChild(valSpan);
          section.appendChild(row);
        }
        card.appendChild(section);
      }
    } else if (shape === 'interactionFrame') {
      const frameEl = doc.createElement('div');
      frameEl.className = 'pf-interaction-frame';

      const tagEl = doc.createElement('span');
      tagEl.className = 'pf-interaction-tag';
      tagEl.textContent = node.stereotype ?? 'sd';
      frameEl.appendChild(tagEl);

      const titleEl = doc.createElement('div');
      titleEl.className = 'pf-node-title pf-interaction-title';
      titleEl.textContent = node.label;
      frameEl.appendChild(titleEl);

      const lines = node.interactionLines ?? [];
      if (lines.length > 0) {
        const section = doc.createElement('div');
        section.className = 'pf-interaction-lines';
        for (const line of lines) {
          const row = doc.createElement('div');
          row.className = 'pf-interaction-line';
          row.textContent = line;
          section.appendChild(row);
        }
        frameEl.appendChild(section);
      }
      card.appendChild(frameEl);
    } else {
      const content = doc.createElement('div');
      content.className = 'pf-node-content';

      if (node.stereotype) {
        const stereoEl = doc.createElement('div');
        stereoEl.className = 'pf-node-stereotype';
        stereoEl.textContent = `<<${node.stereotype}>>`;
        content.appendChild(stereoEl);
      }

      const titleEl = doc.createElement('div');
      titleEl.className = 'pf-node-title';
      titleEl.textContent = node.label;

      if (node.icon) {
        const iconPaths = getFlowNodeIconPaths(node.icon);
        const titleRow = doc.createElement('div');
        titleRow.className = 'pf-node-title-row';
        const iconSvg = createSvgEl(doc, 'svg', {
          class: 'pf-node-icon',
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.5',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          'aria-hidden': 'true',
        });
        for (const d of iconPaths) {
          iconSvg.appendChild(createSvgEl(doc, 'path', { d }));
        }
        titleRow.appendChild(iconSvg);
        titleRow.appendChild(titleEl);
        content.appendChild(titleRow);
      } else {
        content.appendChild(titleEl);
      }

      if (node.subtitle) {
        const subEl = doc.createElement('div');
        subEl.className = 'pf-node-subtitle';
        subEl.textContent = node.subtitle;
        content.appendChild(subEl);
      }

      if (node.type || node.locked) {
        const metaEl = doc.createElement('div');
        metaEl.className = 'pf-node-meta';
        if (node.type) {
          const typeBadge = doc.createElement('span');
          typeBadge.className = 'pf-node-type';
          typeBadge.textContent = node.type;
          metaEl.appendChild(typeBadge);
        }
        if (node.locked) {
          const lockEl = doc.createElement('span');
          lockEl.className = 'pf-node-lock';
          lockEl.textContent = ctx.messages.lockedBadge;
          metaEl.appendChild(lockEl);
        }
        content.appendChild(metaEl);
      }

      card.appendChild(content);
    }

    const wrapper = doc.createElement('div');
    wrapper.className = 'pf-node-wrapper';
    wrapper.setAttribute('role', 'group');
    wrapper.dataset.nodeGroup = node.id;
    wrapper.setAttribute('aria-label', node.label || node.id);
    if (card.dataset.umlComponent) {
      wrapper.dataset.umlComponent = card.dataset.umlComponent;
    }
    if (card.dataset.umlComposite) {
      wrapper.dataset.umlComposite = card.dataset.umlComposite;
    }
    wrapper.appendChild(card);

    const ports = node.ports ?? [];
    const resolvedPorts = ports.map((port) => ({
      port,
      anchor: resolvePortAnchor(
        node,
        port.id,
        defaultSide(ctx.direction, port.direction),
        DEFAULT_NODE_WIDTH,
        DEFAULT_NODE_HEIGHT,
        ctx.direction
      ),
    }));
    const sideBuckets = new Map<FlowPortSide, Array<{ portId: string; coord: number }>>();
    for (const item of resolvedPorts) {
      const coord = item.anchor.side === 'left' || item.anchor.side === 'right' ? item.anchor.y : item.anchor.x;
      const list = sideBuckets.get(item.anchor.side) ?? [];
      list.push({ portId: item.port.id, coord });
      sideBuckets.set(item.anchor.side, list);
    }
    const minDistByPortId = new Map<string, number>();
    for (const bucket of sideBuckets.values()) {
      bucket.sort((a, b) => a.coord - b.coord);
      for (let i = 0; i < bucket.length; i++) {
        let minD = Number.POSITIVE_INFINITY;
        if (i > 0) minD = Math.min(minD, Math.abs(bucket[i]!.coord - bucket[i - 1]!.coord));
        if (i + 1 < bucket.length) minD = Math.min(minD, Math.abs(bucket[i + 1]!.coord - bucket[i]!.coord));
        minDistByPortId.set(bucket[i]!.portId, minD);
      }
    }

    for (const { port, anchor } of resolvedPorts) {
      const portBtn = doc.createElement('button');
      portBtn.type = 'button';
      portBtn.className = 'pf-port';
      portBtn.dataset.nodeId = node.id;
      portBtn.dataset.portId = port.id;
      portBtn.dataset.portDir = port.direction;
      portBtn.dataset.pfFocusKey = `port:${node.id}:${port.id}`;
      if (port.dataType) portBtn.dataset.portType = port.dataType;
      const pKey = portCandidateKey(node.id, port.id);
      const isPending = ctx.pendingPortKey === pKey;
      portBtn.setAttribute('aria-pressed', isPending ? 'true' : 'false');
      if (isPending) {
        portBtn.dataset.portPending = 'true';
      }
      const candidate = ctx.portCandidates.get(pKey);
      if (candidate) {
        portBtn.dataset.portCandidate = candidate;
      }
      const neighborDist = minDistByPortId.get(port.id) ?? Number.POSITIVE_INFINITY;
      const alongSideHit = Number.isFinite(neighborDist)
        ? Math.min(24, Math.max(14, Math.floor(neighborDist) - 2))
        : 24;
      const isVerticalSide = anchor.side === 'left' || anchor.side === 'right';
      portBtn.style.setProperty('--pf-port-hit-w', `${isVerticalSide ? 24 : alongSideHit}px`);
      portBtn.style.setProperty('--pf-port-hit-h', `${isVerticalSide ? alongSideHit : 24}px`);
      portBtn.style.left = `${anchor.x}px`;
      portBtn.style.top = `${anchor.y}px`;
      portBtn.setAttribute('aria-label', buildFlowPortAccessibleLabel(node, port, ctx.messages));
      portBtn.title = port.dataType ? `${port.label ?? port.id} (${port.dataType})` : (port.label ?? port.id);
      wrapper.appendChild(portBtn);
    }

    if (
      ctx.editable &&
      !node.locked &&
      selected &&
      ctx.selectedNodeIds.size === 1 &&
      ctx.selectedEdgeIds.size === 0
    ) {
      const resizeHandle = doc.createElement('button');
      resizeHandle.type = 'button';
      resizeHandle.className = 'pf-resize-handle';
      resizeHandle.dataset.nodeId = node.id;
      resizeHandle.dataset.pfFocusKey = `resize:${node.id}`;
      resizeHandle.style.left = `${node.x + nw}px`;
      resizeHandle.style.top = `${node.y + nh}px`;
      resizeHandle.setAttribute(
        'aria-label',
        ctx.messages.resizeHandleLabel.replace('{label}', node.label || node.id)
      );
      wrapper.appendChild(resizeHandle);
    }

    dom.nodesLayer.appendChild(wrapper);
  }

  // Marquee selection rectangle
  if (ctx.marqueeRect) {
    dom.marqueeEl.hidden = false;
    dom.marqueeEl.style.left = `${ctx.marqueeRect.x}px`;
    dom.marqueeEl.style.top = `${ctx.marqueeRect.y}px`;
    dom.marqueeEl.style.width = `${ctx.marqueeRect.width}px`;
    dom.marqueeEl.style.height = `${ctx.marqueeRect.height}px`;
  } else {
    dom.marqueeEl.hidden = true;
  }

  renderMinimap(doc, dom, ctx);
  renderMoveBar(doc, dom, ctx);
  renderFindPanel(doc, dom, ctx);
  renderTextView(doc, dom, ctx);
  restoreFocusKey(dom.root, focusKey);
}

function renderFindPanel(doc: Document, dom: FlowDomHandles, ctx: FlowRenderContext): void {
  const open = Boolean(ctx.findPanelOpen) && !hasSpecialDiagram(ctx);
  dom.findPanel.hidden = !open;
  if (!open) return;

  dom.findPanel.setAttribute('aria-label', ctx.messages.findLabel);

  if (dom.findPanel.dataset.built !== 'true') {
    dom.findPanel.dataset.built = 'true';

    const header = doc.createElement('div');
    header.className = 'pf-find-header';

    const input = doc.createElement('input');
    input.type = 'search';
    input.className = 'pf-find-input';
    input.setAttribute('data-pf-find-input', 'true');
    input.setAttribute('data-pf-focus-key', 'find:input');

    const closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pf-btn pf-btn-icon';
    closeBtn.setAttribute('data-pf-find-close', 'true');
    closeBtn.textContent = '×';

    header.append(input, closeBtn);

    const status = doc.createElement('div');
    status.className = 'pf-find-status';
    status.setAttribute('data-pf-find-status', 'true');

    const list = doc.createElement('div');
    list.className = 'pf-find-list';
    list.setAttribute('data-pf-find-list', 'true');

    const traceBar = doc.createElement('div');
    traceBar.className = 'pf-trace-bar';
    traceBar.setAttribute('data-pf-trace-bar', 'true');

    const traceEdges = doc.createElement('div');
    traceEdges.className = 'pf-trace-edges';
    traceEdges.setAttribute('data-pf-trace-edges', 'true');

    const footer = doc.createElement('div');
    footer.className = 'pf-find-footer';

    const restoreBtn = doc.createElement('button');
    restoreBtn.type = 'button';
    restoreBtn.className = 'pf-btn';
    restoreBtn.setAttribute('data-pf-find-restore', 'true');
    footer.appendChild(restoreBtn);

    dom.findPanel.append(header, status, list, traceBar, traceEdges, footer);
  }

  const input = dom.findPanel.querySelector<HTMLInputElement>('[data-pf-find-input]')!;
  input.placeholder = ctx.messages.findPlaceholder;
  input.setAttribute('aria-label', ctx.messages.findLabel);
  const activeEl = getActiveElementInRoot(dom.root);
  const nextQuery = ctx.searchQuery ?? '';
  if (activeEl !== input && input.value !== nextQuery) {
    input.value = nextQuery;
  }

  const closeBtn = dom.findPanel.querySelector<HTMLButtonElement>('[data-pf-find-close]')!;
  closeBtn.setAttribute('aria-label', ctx.messages.closeFind);
  closeBtn.title = ctx.messages.closeFind;

  const matches = ctx.searchMatches ?? [];
  const statusEl = dom.findPanel.querySelector<HTMLElement>('[data-pf-find-status]')!;
  if (nextQuery.trim().length === 0) {
    statusEl.textContent = ctx.activeTrace ? ctx.activeTrace.summaryText : ctx.messages.traceEmpty;
  } else if (matches.length === 0) {
    statusEl.textContent = ctx.messages.findNoMatches;
  } else {
    statusEl.textContent = ctx.messages.findResultsCount.replace('{count}', String(matches.length));
  }

  const listEl = dom.findPanel.querySelector<HTMLElement>('[data-pf-find-list]')!;
  listEl.replaceChildren();
  for (const m of matches) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'pf-find-hit';
    btn.setAttribute('data-pf-find-hit', m.nodeId);
    btn.setAttribute('data-pf-focus-key', `find-hit:${m.nodeId}`);
    btn.setAttribute('aria-pressed', ctx.selectedNodeIds.has(m.nodeId) ? 'true' : 'false');
    btn.textContent = `${m.label} (${m.nodeId})`;
    listEl.appendChild(btn);
  }

  const traceBar = dom.findPanel.querySelector<HTMLElement>('[data-pf-trace-bar]')!;
  traceBar.replaceChildren();
  const targetNodeId =
    [...ctx.selectedNodeIds][0] ??
    ctx.activeTrace?.originNodeId ??
    matches[0]?.nodeId ??
    '';
  const traceDirs: Array<{ dir: 'incoming' | 'outgoing' | 'both' | 'clear'; label: string }> = [
    { dir: 'incoming', label: ctx.messages.traceIncoming },
    { dir: 'outgoing', label: ctx.messages.traceOutgoing },
    { dir: 'both', label: ctx.messages.traceBoth },
    { dir: 'clear', label: ctx.messages.traceClear },
  ];
  for (const t of traceDirs) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'pf-btn';
    btn.setAttribute('data-pf-trace', t.dir);
    if (targetNodeId) btn.setAttribute('data-pf-trace-node', targetNodeId);
    btn.textContent = t.label;
    btn.disabled = t.dir !== 'clear' ? !targetNodeId : (!ctx.activeTrace && !nextQuery.trim());
    if (t.dir !== 'clear' && ctx.activeTrace?.direction === t.dir) {
      btn.setAttribute('aria-pressed', 'true');
    }
    traceBar.appendChild(btn);
  }

  const traceEdgesEl = dom.findPanel.querySelector<HTMLElement>('[data-pf-trace-edges]')!;
  traceEdgesEl.replaceChildren();
  if (ctx.activeTrace) {
    if (ctx.activeTrace.edges.length === 0) {
      traceEdgesEl.textContent = ctx.activeTrace.summaryText;
    } else {
      const nodeMap = new Map(ctx.nodes.map((n) => [n.id, n.label]));
      for (const edgeItem of ctx.activeTrace.edges) {
        const row = doc.createElement('div');
        row.className = 'pf-trace-edge-item';
        const src = nodeMap.get(edgeItem.sourceNodeId) ?? edgeItem.sourceNodeId;
        const tgt = nodeMap.get(edgeItem.targetNodeId) ?? edgeItem.targetNodeId;
        row.textContent = `${src} -> ${tgt}${edgeItem.label ? `: ${edgeItem.label}` : ''}`;
        traceEdgesEl.appendChild(row);
      }
    }
  }

  const restoreBtn = dom.findPanel.querySelector<HTMLButtonElement>('[data-pf-find-restore]')!;
  restoreBtn.textContent = ctx.messages.restoreView;
  restoreBtn.disabled = !ctx.hasSavedViewportBeforeSearch;
}
