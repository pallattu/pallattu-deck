import { buildFlowSvgMarkup, exportFlowPngDataUrl } from './export-svg.js';
import {
  detectSpecialDiagramKind,
  formatMissingFlowRendererMessage,
  hasSpecialDiagram,
  resolveFlowSpecialRenderer,
  type FlowCoreConfig,
  type FlowSpecialGraphSlice,
  type FlowSpecialRendererEntry,
} from './flow-registry.js';
import { FlowHistoryStack } from './history.js';
import { attachFlowInteractions } from './interactions.js';
import { DEFAULT_NODE_HEIGHT, DEFAULT_NODE_WIDTH, autoLayoutFlowGraph, computeGraphBounds } from './layout.js';
import {
  computeAlignedNodes,
  computeDistributedNodes,
  computeMatchedSizeNodes,
  computeResizedNode,
  type FlowAlignCommand,
  type FlowDistributeAxis,
  type FlowMatchSizeMode,
} from './align.js';
import {
  extractFlowClipboardSelection,
  instantiateFlowClipboardPaste,
  type FlowClipboardPayload,
} from './clipboard.js';
import {
  createGroupFromSelection,
  moveNodesBetweenGroups,
  nestGroup as nestFlowGroup,
  renameGroup as renameFlowGroup,
  setGroupCollapsed as setFlowGroupCollapsed,
  ungroupNodes,
} from './group-ops.js';
import {
  searchFlowNodes,
  traceFlowDependencies,
  type FlowDependencyTrace,
  type FlowNodeSearchMatch,
  type FlowTraceDirection,
} from './search.js';
import {
  cloneFlowConfig,
  parseFlowConfig,
  previewFlowJsonImport,
  serializeFlowConfig,
} from './serialize.js';
import { resolveNodeSize, sanitizeFlowColor } from './shapes.js';
import { routeAllFlowEdges } from './routing.js';
import {
  createFlowDom,
  renderFlowCanvas,
  updateFlowDragFrame,
  updateFlowViewport,
  type DraftEdgePreview,
  type FlowDomHandles,
  type FlowRenderContext,
} from './render-canvas.js';
import type {
  FlowAutoLayoutOptions,
  FlowEdge,
  FlowGitGraph,
  FlowGraphConfig,
  FlowGroup,
  FlowJourneyDiagram,
  FlowJsonImportPreviewResult,
  FlowLayoutDirection,
  FlowLayoutMode,
  FlowNode,
  FlowPacketDiagram,
  FlowPoint,
  FlowPort,
  FlowQuadrantDiagram,
  FlowRect,
  FlowSequenceDiagram,
  FlowTimelineDiagram,
  FlowTimingDiagram,
} from './types.js';
import { ensureFlowStyles } from './ui-styles.js';
import {
  cloneFlowSnapshot,
  defaultFlowMessages,
  type FlowAlignmentGuide,
  type FlowChangeAction,
  type FlowMessages,
  type FlowReconnectEdgeResult,
  type FlowSnapshot,
  type FlowTextDirection,
  type FlowTheme,
  type FlowViewport,
  type PallattuFlowOptions,
  type PallattuFlowState,
} from './ui-types.js';
import { canConnectPorts, validateFlowGraph } from './validate.js';

/** Modular interactive flow engine that resolves specialized diagram renderers from config or the global registry. */
export class PallattuFlowCore {
  private readonly container: HTMLElement;
  private readonly instanceRenderers: readonly FlowSpecialRendererEntry[] | undefined;
  private options: PallattuFlowOptions;
  private nodes: FlowNode[];
  private edges: FlowEdge[];
  private groups: FlowGroup[];
  private sequence: FlowSequenceDiagram | undefined;
  private gitGraph: FlowGitGraph | undefined;
  private timeline: FlowTimelineDiagram | undefined;
  private journey: FlowJourneyDiagram | undefined;
  private packet: FlowPacketDiagram | undefined;
  private quadrant: FlowQuadrantDiagram | undefined;
  private timing: FlowTimingDiagram | undefined;
  private layoutMode: FlowLayoutMode | undefined;
  private diagramKind: string | undefined;
  private documentId: string | undefined;
  private documentTitle: string | undefined;
  private documentMetadata: Record<string, unknown> | undefined;
  private minimapVisible: boolean;
  private textViewVisible = false;
  private fullscreen = false;
  private findPanelOpen = false;
  private searchQuery = '';
  private searchMatches: FlowNodeSearchMatch[] = [];
  private highlightedNodeIds = new Set<string>();
  private highlightedEdgeIds = new Set<string>();
  private activeTrace: FlowDependencyTrace | null = null;
  private savedViewportBeforeSearch: FlowViewport | null = null;
  private lastPointerDownAt = 0;
  private viewport: FlowViewport;
  private selectedNodeIds = new Set<string>();
  private selectedEdgeIds = new Set<string>();
  private history = new FlowHistoryStack(100);
  private revision = 0;
  private savedRevision = 0;
  private nextRevision = 0;
  private undoRevisions: number[] = [];
  private redoRevisions: number[] = [];
  private lastEmittedDirty = false;
  private guides: FlowAlignmentGuide[] = [];
  private draftEdge: DraftEdgePreview | null = null;
  private portCandidates = new Map<string, 'valid' | 'invalid'>();
  private pendingPortKey: string | null = null;
  private pendingReconnect: { edgeId: string; endpoint: 'source' | 'target' } | null = null;
  private marqueeRect: FlowRect | null = null;
  private previewRects: FlowRect[] = [];
  private clipboard: FlowClipboardPayload | null = null;
  private pendingHistoryBeforeDrag = false;
  private lastReportedMissingRendererKind: string | null = null;
  private destroyed = false;

  private readonly dom: FlowDomHandles;
  private readonly detachInteractions: () => void;
  private readonly resizeObserver: ResizeObserver | null = null;
  private readonly onDocEscape = (e: KeyboardEvent): void => {
    if (!this.fullscreen || e.key !== 'Escape') return;
    const target = e.target as Node | null;
    if (target && this.dom.root.contains(target)) return;
    e.preventDefault();
    this.setFullscreen(false);
  };
  private readonly onViewportPointerDownCapture = (): void => {
    this.lastPointerDownAt = Date.now();
  };
  private readonly onNodesFocusIn = (e: FocusEvent): void => {
    if (this.destroyed) return;
    if (Date.now() - this.lastPointerDownAt < 120) return;
    const target = e.target as HTMLElement | null;
    const nodeEl = target?.closest<HTMLElement>('[data-node-id]');
    const nodeId = nodeEl?.dataset.nodeId;
    if (nodeId) {
      this.scrollNodeIntoView(nodeId);
    }
  };

  constructor(container: HTMLElement, options: PallattuFlowOptions, config?: FlowCoreConfig) {
    if (typeof document === 'undefined') {
      throw new Error('PallattuFlowCore requires a browser DOM environment.');
    }
    this.container = container;
    this.options = { ...options };
    this.instanceRenderers = config?.renderers;
    this.minimapVisible = options.showMinimap ?? true;
    this.diagramKind = options.diagramKind;
    this.documentId = options.documentId;
    this.documentTitle = options.documentTitle;
    this.documentMetadata = options.documentMetadata
      ? { ...options.documentMetadata }
      : undefined;

    const snap = cloneFlowSnapshot({
      nodes: options.nodes,
      edges: options.edges,
      groups: options.groups ?? [],
      sequence: options.sequence,
      gitGraph: options.gitGraph,
      timeline: options.timeline,
      journey: options.journey,
      packet: options.packet,
      quadrant: options.quadrant,
      timing: options.timing,
      layoutMode: options.layoutMode,
      direction: options.direction,
      diagramKind: options.diagramKind,
    });
    this.nodes = snap.nodes;
    this.edges = snap.edges;
    this.groups = snap.groups;
    this.sequence = snap.sequence;
    this.gitGraph = snap.gitGraph;
    this.timeline = snap.timeline;
    this.journey = snap.journey;
    this.packet = snap.packet;
    this.quadrant = snap.quadrant;
    this.timing = snap.timing;
    this.layoutMode = snap.layoutMode;
    this.diagramKind = snap.diagramKind ?? options.diagramKind;
    this.viewport = {
      x: options.viewport?.x ?? 24,
      y: options.viewport?.y ?? 24,
      zoom: this.clampZoom(options.viewport?.zoom ?? 1),
    };

    const rootNode = container.getRootNode?.();
    if (typeof ShadowRoot !== 'undefined' && rootNode instanceof ShadowRoot) {
      ensureFlowStyles(rootNode);
    } else {
      ensureFlowStyles(container.ownerDocument);
    }

    this.dom = createFlowDom(container.ownerDocument);
    this.container.replaceChildren(this.dom.root);

    this.detachInteractions = attachFlowInteractions(this.dom, {
      getMessages: () => this.getMessages(),
      getState: () => ({
        nodes: this.nodes,
        edges: this.edges,
        direction: this.getDirection(),
        editable: this.isEditable(),
        snapToGrid: this.options.snapToGrid ?? true,
        gridSize: Math.max(4, this.options.gridSize ?? 16),
        minZoom: this.getMinZoom(),
        maxZoom: this.getMaxZoom(),
        viewport: this.viewport,
        selectedNodeIds: this.selectedNodeIds,
        selectedEdgeIds: this.selectedEdgeIds,
      }),
      setPreview: (preview) => {
        if (preview.guides !== undefined) this.guides = preview.guides;
        if (preview.draftEdge !== undefined) this.draftEdge = preview.draftEdge;
        if (preview.portCandidates !== undefined) this.portCandidates = preview.portCandidates;
        if (preview.pendingPortKey !== undefined) this.pendingPortKey = preview.pendingPortKey;
        if (preview.pendingReconnect !== undefined) this.pendingReconnect = preview.pendingReconnect;
        if (preview.marqueeRect !== undefined) this.marqueeRect = preview.marqueeRect;
        this.render();
      },
      setViewport: (vp) => this.setViewport(vp),
      setSelection: (nodeIds, edgeIds) => this.applySelection(nodeIds, edgeIds),
      beginDragHistory: () => {
        if (this.destroyed) return;
        this.history.pushTentative(this.captureSnapshot());
        this.undoRevisions.push(this.revision);
        if (this.undoRevisions.length > 100) this.undoRevisions.shift();
        this.redoRevisions = [];
        this.pendingHistoryBeforeDrag = true;
      },
      cancelPendingHistory: () => {
        if (this.destroyed) return;
        if (this.pendingHistoryBeforeDrag) {
          this.history.discardLast();
          this.undoRevisions.pop();
          this.pendingHistoryBeforeDrag = false;
          this.render();
        }
      },
      moveNodes: (updates, commit, action, guides) => this.applyNodeMoves(updates, commit, action, guides),
      connectPorts: (sn, sp, tn, tp) => this.createEdge(sn, sp, tn, tp),
      reconnectEdge: (edgeId, endpoints) => this.reconnectEdge(edgeId, endpoints),
      rejectPortConnection: (reason) => {
        const msg = this.getMessages().incompatiblePorts.replace('{reason}', reason);
        this.announce(msg);
      },
      announceStatus: (msg) => this.announce(msg),
      announceLockedNode: (label) => {
        this.announce(this.getMessages().lockedNode.replace('{label}', label));
      },
      deleteSelection: () => this.deleteSelection(),
      undo: () => this.undo(),
      redo: () => this.redo(),
      zoomBy: (factor, focalClient) => this.zoomBy(factor, focalClient),
      fitView: () => this.fitView(),
      autoLayout: () => this.autoLayout(),
      exportSvg: () => {
        this.downloadSvg();
      },
      toggleMinimap: () => {
        this.toggleMinimap();
      },
      toggleTextView: () => {
        this.toggleTextView();
      },
      toggleFindPanel: () => {
        this.toggleFindPanel();
      },
      setFindPanelVisible: (visible) => {
        this.setFindPanelVisible(visible);
      },
      searchNodes: (query) => {
        this.searchNodes(query);
      },
      focusSearchResult: (nodeId) => {
        this.focusSearchResult(nodeId);
      },
      traceDependencies: (nodeId, direction) => {
        this.traceDependencies(nodeId, direction);
      },
      clearHighlight: () => {
        this.clearHighlight();
      },
      restoreViewportBeforeSearch: () => {
        this.restoreViewportBeforeSearch();
      },
      copySelection: () => {
        this.copySelection();
      },
      pasteClipboard: () => {
        this.pasteClipboard();
      },
      duplicateSelection: () => {
        this.duplicateSelection();
      },
      toggleGroupCollapsed: (groupId) => {
        this.toggleGroupCollapsed(groupId);
      },
      moveSelectionBetweenGroups: (delta) => {
        this.moveSelectionBetweenGroups(delta);
      },
      resizeNode: (nodeId, size, commit) => {
        this.resizeNode(nodeId, size, { commit });
      },
      addEdgeWaypoint: (edgeId, point, insertIndex) =>
        this.addEdgeWaypoint(edgeId, point, insertIndex, { focus: true }),
      moveEdgeWaypoint: (edgeId, index, point, commit) =>
        this.moveEdgeWaypoint(edgeId, index, point, { commit }),
      removeEdgeWaypoint: (edgeId, index) => {
        this.removeEdgeWaypoint(edgeId, index);
      },
      setEdgeWaypoints: (edgeId, waypoints, commit) => {
        this.setEdgeWaypoints(edgeId, waypoints, { commit });
      },
      resetEdgeWaypoints: (edgeId) => {
        this.resetEdgeWaypoints(edgeId);
      },
      focusEdge: (edgeId) => this.focusEdge(edgeId),
      focusEdgeWaypoint: (edgeId, index) => this.focusEdgeWaypoint(edgeId, index),
      toggleFullscreen: () => {
        this.toggleFullscreen();
      },
      panBy: (dx, dy) => {
        this.panBy(dx, dy);
      },
      nudgeSelection: (dx, dy) => {
        this.nudgeSelection(dx, dy);
      },
      selectAndFocusNode: (nodeId) => {
        this.applySelection([nodeId], []);
        this.focusNode(nodeId);
      },
      selectAndFocusEdge: (edgeId) => {
        this.applySelection([], [edgeId]);
        this.focusEdge(edgeId);
      },
      isFullscreen: () => this.fullscreen,
    });

    this.dom.viewport.addEventListener('pointerdown', this.onViewportPointerDownCapture, true);
    this.dom.nodesLayer.addEventListener('focusin', this.onNodesFocusIn);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (!this.destroyed) this.renderViewportOnly();
      });
      this.resizeObserver.observe(this.dom.viewport);
    }

    this.render();
  }

  private captureSnapshot(): FlowSnapshot {
    return {
      nodes: this.nodes,
      edges: this.edges,
      groups: this.groups,
      layoutMode: this.layoutMode,
      direction: this.getDirection(),
      diagramKind: this.diagramKind,
      sequence: this.sequence,
      gitGraph: this.gitGraph,
      timeline: this.timeline,
      journey: this.journey,
      packet: this.packet,
      quadrant: this.quadrant,
      timing: this.timing,
    };
  }

  private getSpecialSlice(): FlowSpecialGraphSlice {
    return {
      sequence: this.sequence,
      gitGraph: this.gitGraph,
      timeline: this.timeline,
      journey: this.journey,
      packet: this.packet,
      quadrant: this.quadrant,
      timing: this.timing,
    };
  }

  private getDirection(): FlowLayoutDirection {
    return this.options.direction ?? 'LR';
  }

  private getTheme(): FlowTheme {
    return this.options.theme ?? 'light';
  }

  private getTextDirection(): FlowTextDirection {
    return this.options.dir ?? 'ltr';
  }

  private isEditable(): boolean {
    return this.options.editable ?? true;
  }

  private getMinZoom(): number {
    return Math.max(0.1, this.options.minZoom ?? 0.25);
  }

  private getMaxZoom(): number {
    return Math.max(this.getMinZoom(), this.options.maxZoom ?? 2.5);
  }

  private clampZoom(zoom: number): number {
    return Math.min(this.getMaxZoom(), Math.max(this.getMinZoom(), Math.round(zoom * 100) / 100));
  }

  private getMessages(): FlowMessages {
    return { ...defaultFlowMessages, ...(this.options.messages ?? {}) };
  }

  private announce(message: string): void {
    if (!this.destroyed) {
      this.dom.liveRegion.textContent = message;
    }
  }

  private pushHistory(): void {
    this.history.push(this.captureSnapshot());
    this.undoRevisions.push(this.revision);
    if (this.undoRevisions.length > 100) this.undoRevisions.shift();
    this.redoRevisions = [];
    this.revision = ++this.nextRevision;
  }

  private bumpRevisionOnly(): void {
    this.redoRevisions = [];
    this.revision = ++this.nextRevision;
  }

  private syncDirtyState(): void {
    const dirty = this.isDirty();
    if (dirty !== this.lastEmittedDirty) {
      this.lastEmittedDirty = dirty;
      this.options.onDirtyChange?.(dirty, this.exportDocument());
    }
  }

  private emitChange(action: FlowChangeAction, affectedIds: string[]): void {
    const snap = cloneFlowSnapshot(this.captureSnapshot());
    this.options.onChange?.({
      nodes: snap.nodes,
      edges: snap.edges,
      groups: snap.groups,
      action,
      affectedIds,
    });
    this.syncDirtyState();
  }

  private applySelection(nodeIds: string[], edgeIds: string[]): void {
    if (this.destroyed) return;
    const nodeSet = new Set(this.nodes.map((n) => n.id));
    const edgeSet = new Set(this.edges.map((e) => e.id));
    this.selectedNodeIds = new Set(nodeIds.filter((id) => nodeSet.has(id)));
    this.selectedEdgeIds = new Set(edgeIds.filter((id) => edgeSet.has(id)));
    this.render();
    this.options.onSelect?.({
      nodeIds: [...this.selectedNodeIds],
      edgeIds: [...this.selectedEdgeIds],
    });
    if (this.selectedNodeIds.size > 0 || this.selectedEdgeIds.size > 0) {
      this.announce(
        this.getMessages()
          .selectedCount.replace('{nodes}', String(this.selectedNodeIds.size))
          .replace('{edges}', String(this.selectedEdgeIds.size))
      );
    }
  }

  private applyNodeMoves(
    updates: ReadonlyMap<string, FlowPoint>,
    commit: boolean,
    action: 'move' | 'keyboard',
    guides?: FlowAlignmentGuide[]
  ): void {
    if (this.destroyed || updates.size === 0) return;
    if (guides !== undefined) {
      this.guides = guides;
    }
    this.nodes = this.nodes.map((n) => {
      const pt = updates.get(n.id);
      return pt ? { ...n, x: pt.x, y: pt.y } : n;
    });
    if (!commit) {
      updateFlowDragFrame(this.dom, this.buildRenderContext(), new Set(updates.keys()));
      return;
    }
    this.render();
    this.pendingHistoryBeforeDrag = false;
    this.history.commitTentative();
    this.revision = ++this.nextRevision;
    this.emitChange(action, [...updates.keys()]);
    this.announce(this.getMessages().movedNodes.replace('{count}', String(updates.size)));
  }

  private createEdge(
    sourceNodeId: string,
    sourcePortId: string | undefined,
    targetNodeId: string,
    targetPortId: string | undefined
  ): void {
    if (this.destroyed) return;
    const compat = canConnectPorts(
      this.nodes,
      this.edges,
      sourceNodeId,
      sourcePortId,
      targetNodeId,
      targetPortId
    );
    if (!compat.compatible) {
      const msg = this.getMessages().incompatiblePorts.replace(
        '{reason}',
        compat.reason ?? 'Incompatible ports.'
      );
      this.announce(msg);
      return;
    }

    this.pushHistory();
    let suffix = this.edges.length + 1;
    let id = `edge-${suffix}`;
    const existingIds = new Set(this.edges.map((e) => e.id));
    while (existingIds.has(id)) {
      suffix += 1;
      id = `edge-${suffix}`;
    }

    const edge: FlowEdge = {
      id,
      sourceNodeId,
      sourcePortId,
      targetNodeId,
      targetPortId,
      routing: this.options.defaultRouting ?? 'bezier',
    };
    this.edges = [...this.edges, edge];
    this.selectedEdgeIds = new Set([id]);
    this.selectedNodeIds.clear();
    this.render();

    const snap = cloneFlowSnapshot(this.captureSnapshot());
    this.options.onConnect?.({ edge: { ...edge }, edges: snap.edges });
    this.emitChange('connect', [id]);
    this.announce(
      this.getMessages()
        .connectedEdge.replace('{source}', sourceNodeId)
        .replace('{target}', targetNodeId)
    );
  }

  private isFocusInsideRoot(): boolean {
    if (this.destroyed) return false;
    const rootNode =
      typeof this.dom.root.getRootNode === 'function'
        ? this.dom.root.getRootNode()
        : this.dom.root.ownerDocument;
    const active =
      rootNode && 'activeElement' in rootNode
        ? (rootNode as Document | ShadowRoot).activeElement
        : this.dom.root.ownerDocument.activeElement;
    return Boolean(active && this.dom.root.contains(active));
  }

  private restoreFocusIfLost(wasInsideRoot: boolean): void {
    if (this.destroyed || !wasInsideRoot || this.isFocusInsideRoot()) return;
    const fallbackTarget =
      this.dom.nodesLayer.querySelector<HTMLElement>('.pf-node') ??
      this.dom.edgesSvg.querySelector<SVGElement>('.pf-edge-group') ??
      this.dom.viewport;
    if (typeof fallbackTarget.focus === 'function') {
      fallbackTarget.focus({ preventScroll: true });
    }
  }

  deleteSelection(): void {
    if (this.destroyed || !this.isEditable()) return;
    if (this.selectedNodeIds.size === 0 && this.selectedEdgeIds.size === 0) return;

    const unlockedRemovedNodes = new Set<string>();
    const lockedSelectedNodes: FlowNode[] = [];
    for (const n of this.nodes) {
      if (this.selectedNodeIds.has(n.id)) {
        if (n.locked) {
          lockedSelectedNodes.push(n);
        } else {
          unlockedRemovedNodes.add(n.id);
        }
      }
    }

    const removedEdgeIds = new Set(
      this.edges.filter((e) => this.selectedEdgeIds.has(e.id)).map((e) => e.id)
    );
    if (unlockedRemovedNodes.size === 0 && removedEdgeIds.size === 0) {
      if (lockedSelectedNodes.length > 0) {
        this.announce(this.getMessages().lockedNode.replace('{label}', lockedSelectedNodes[0]!.label));
      } else {
        this.selectedNodeIds.clear();
        this.selectedEdgeIds.clear();
      }
      return;
    }

    const affected = [...unlockedRemovedNodes, ...removedEdgeIds];
    this.pushHistory();
    this.nodes = this.nodes.filter((n) => !unlockedRemovedNodes.has(n.id));
    this.edges = this.edges.filter(
      (e) =>
        !this.selectedEdgeIds.has(e.id) &&
        !unlockedRemovedNodes.has(e.sourceNodeId) &&
        !unlockedRemovedNodes.has(e.targetNodeId)
    );
    this.selectedNodeIds = new Set(lockedSelectedNodes.map((n) => n.id));
    this.selectedEdgeIds.clear();
    this.render();
    this.options.onSelect?.({
      nodeIds: [...this.selectedNodeIds],
      edgeIds: [],
    });
    this.emitChange('delete', affected);
    const msgs = this.getMessages();
    if (lockedSelectedNodes.length > 0) {
      this.announce(
        `${msgs.deletedSelection}. ${msgs.lockedNode.replace('{label}', lockedSelectedNodes[0]!.label)}`
      );
    } else {
      this.announce(msgs.deletedSelection);
    }
    this.restoreFocusIfLost(true);
  }

  private snapCoord(value: number): number {
    if (!(this.options.snapToGrid ?? true)) return Math.round(value);
    const grid = Math.max(4, this.options.gridSize ?? 16);
    return Math.round(value / grid) * grid;
  }

  clientToWorld(clientX: number, clientY: number, snap = true): FlowPoint {
    const rect = this.dom.viewport.getBoundingClientRect();
    const zoom = Math.max(0.1, this.viewport.zoom || 1);
    const rawX = (clientX - rect.left - this.viewport.x) / zoom;
    const rawY = (clientY - rect.top - this.viewport.y) / zoom;
    return snap ? { x: this.snapCoord(rawX), y: this.snapCoord(rawY) } : { x: rawX, y: rawY };
  }

  getViewportCenterWorld(snap = true): FlowPoint {
    const rect = this.dom.viewport.getBoundingClientRect();
    const width = rect.width > 0 ? rect.width : 640;
    const height = rect.height > 0 ? rect.height : 420;
    return this.clientToWorld(rect.left + width / 2, rect.top + height / 2, snap);
  }

  focusNode(nodeId: string): boolean {
    if (this.destroyed) return false;
    this.scrollNodeIntoView(nodeId);
    const nodes = this.dom.nodesLayer.querySelectorAll<HTMLElement>('.pf-node');
    for (const el of nodes) {
      if (el.dataset.nodeId === nodeId) {
        if (typeof el.focus === 'function') {
          el.focus({ preventScroll: true });
        }
        return true;
      }
    }
    return false;
  }

  scrollNodeIntoView(nodeId: string, margin = 24): boolean {
    if (this.destroyed) return false;
    const node = this.nodes.find((n) => n.id === nodeId);
    if (!node) return false;
    const { width: nw, height: nh } = resolveNodeSize(node, DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT);
    const rect = this.dom.viewport.getBoundingClientRect();
    const viewW = rect.width > 0 ? rect.width : 640;
    const viewH = rect.height > 0 ? rect.height : 420;
    const zoom = Math.max(0.1, this.viewport.zoom || 1);

    const left = node.x * zoom + this.viewport.x;
    const top = node.y * zoom + this.viewport.y;
    const right = (node.x + nw) * zoom + this.viewport.x;
    const bottom = (node.y + nh) * zoom + this.viewport.y;

    const effMarginX = Math.min(margin, Math.max(8, viewW / 6));
    const effMarginY = Math.min(margin, Math.max(8, viewH / 6));

    let dx = 0;
    let dy = 0;
    if (left < effMarginX) {
      dx = effMarginX - left;
    } else if (right > viewW - effMarginX) {
      dx = Math.max(effMarginX - left, viewW - effMarginX - right);
    }
    if (top < effMarginY) {
      dy = effMarginY - top;
    } else if (bottom > viewH - effMarginY) {
      dy = Math.max(effMarginY - top, viewH - effMarginY - bottom);
    }

    if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) {
      this.setViewport({
        x: Math.round(this.viewport.x + dx),
        y: Math.round(this.viewport.y + dy),
      });
      return true;
    }
    return false;
  }

  panBy(dx: number, dy: number): void {
    if (this.destroyed || (dx === 0 && dy === 0)) return;
    this.setViewport({
      x: Math.round(this.viewport.x + dx),
      y: Math.round(this.viewport.y + dy),
    });
    this.announce(this.getMessages().panAnnouncement);
  }

  nudgeSelection(dx: number, dy: number): boolean {
    if (this.destroyed || !this.isEditable() || this.selectedNodeIds.size === 0) return false;
    if (dx === 0 && dy === 0) return false;

    const updates = new Map<string, FlowPoint>();
    let firstLocked: FlowNode | undefined;
    for (const id of this.selectedNodeIds) {
      const node = this.nodes.find((n) => n.id === id);
      if (!node) continue;
      if (node.locked) {
        if (!firstLocked) firstLocked = node;
        continue;
      }
      updates.set(id, { x: node.x + dx, y: node.y + dy });
    }

    if (updates.size === 0) {
      if (firstLocked) {
        this.announce(this.getMessages().lockedNode.replace('{label}', firstLocked.label));
      }
      return false;
    }

    this.pushHistory();
    this.nodes = this.nodes.map((n) => {
      const pt = updates.get(n.id);
      return pt ? { ...n, x: pt.x, y: pt.y } : n;
    });
    this.render();
    const firstMovedId = updates.keys().next().value as string | undefined;
    if (firstMovedId) {
      this.scrollNodeIntoView(firstMovedId);
    }
    this.emitChange('keyboard', [...updates.keys()]);
    this.announce(this.getMessages().movedNodes.replace('{count}', String(updates.size)));
    return true;
  }

  focusEdge(edgeId: string): boolean {
    if (this.destroyed) return false;
    const edges = this.dom.edgesSvg.querySelectorAll<SVGElement>('.pf-edge-group');
    for (const el of edges) {
      if (el.getAttribute('data-edge-id') === edgeId) {
        if (typeof (el as unknown as HTMLElement).focus === 'function') {
          (el as unknown as HTMLElement).focus({ preventScroll: true });
        }
        return true;
      }
    }
    return false;
  }

  focusEdgeWaypoint(edgeId: string, index: number): boolean {
    if (this.destroyed) return false;
    const handles = this.dom.edgesSvg.querySelectorAll<SVGElement>('.pf-edge-waypoint');
    for (const el of handles) {
      if (
        el.getAttribute('data-edge-id') === edgeId &&
        Number(el.getAttribute('data-waypoint-index')) === index
      ) {
        if (typeof (el as unknown as HTMLElement).focus === 'function') {
          (el as unknown as HTMLElement).focus({ preventScroll: true });
        }
        return true;
      }
    }
    return false;
  }

  addNode(
    node: Omit<FlowNode, 'id'> & { id?: string },
    opts: { select?: boolean; focus?: boolean; recordHistory?: boolean } = {}
  ): FlowNode {
    if (this.destroyed) {
      throw new Error('Cannot add node to a destroyed PallattuFlowCore instance.');
    }
    const existingIds = new Set(this.nodes.map((n) => n.id));
    let id = node.id?.trim() || '';
    if (!id || existingIds.has(id)) {
      let idx = this.nodes.length + 1;
      id = `node_${idx}`;
      while (existingIds.has(id)) {
        idx += 1;
        id = `node_${idx}`;
      }
    }

    const sanitizedColor = node.color ? sanitizeFlowColor(node.color) : undefined;
    const created: FlowNode = {
      ...node,
      id,
      x: this.snapCoord(node.x),
      y: this.snapCoord(node.y),
      ports:
        node.ports !== undefined
          ? node.ports.map((p) => ({ ...p }))
          : [
              { id: 'in', direction: 'in' },
              { id: 'out', direction: 'out' },
            ],
      ...(sanitizedColor ? { color: sanitizedColor } : {}),
    };
    if (!sanitizedColor) {
      delete created.color;
    }

    if (opts.recordHistory !== false) {
      this.pushHistory();
    } else {
      this.bumpRevisionOnly();
    }
    this.nodes = [...this.nodes, created];

    const shouldSelect = opts.select !== false;
    if (shouldSelect) {
      this.selectedNodeIds = new Set([created.id]);
      this.selectedEdgeIds.clear();
    }

    this.render();
    if (shouldSelect) {
      this.options.onSelect?.({
        nodeIds: [...this.selectedNodeIds],
        edgeIds: [...this.selectedEdgeIds],
      });
    }
    this.emitChange('add', [created.id]);
    this.announce(this.getMessages().addedNode.replace('{label}', created.label || created.id));
    if (opts.focus !== false) {
      this.focusNode(created.id);
    }

    return cloneFlowSnapshot({ nodes: [created], edges: [], groups: [] }).nodes[0]!;
  }

  updateNode(
    nodeId: string,
    patch: Partial<Omit<FlowNode, 'id'>>,
    opts: { recordHistory?: boolean } = {}
  ): FlowNode | null {
    if (this.destroyed) return null;
    const existing = this.nodes.find((n) => n.id === nodeId);
    if (!existing) return null;
    if (existing.locked && !('locked' in patch && patch.locked === false)) {
      this.announce(this.getMessages().lockedNode.replace('{label}', existing.label));
      return null;
    }

    if (opts.recordHistory !== false) {
      this.pushHistory();
    } else {
      this.bumpRevisionOnly();
    }

    let updated: FlowNode = { ...existing, ...patch, id: existing.id };
    if ('color' in patch) {
      const sanitized = patch.color ? sanitizeFlowColor(patch.color) : undefined;
      if (sanitized) {
        updated.color = sanitized;
      } else {
        delete updated.color;
      }
    }
    if ('subtitle' in patch && !patch.subtitle) {
      delete updated.subtitle;
    }
    if ('stereotype' in patch && !patch.stereotype) {
      delete updated.stereotype;
    }
    if ('icon' in patch && !patch.icon) {
      delete updated.icon;
    }
    if ('x' in patch && typeof patch.x === 'number') {
      updated.x = this.snapCoord(patch.x);
    }
    if ('y' in patch && typeof patch.y === 'number') {
      updated.y = this.snapCoord(patch.y);
    }

    this.nodes = this.nodes.map((n) => (n.id === nodeId ? updated : n));
    this.render();
    this.emitChange('edit', [nodeId]);
    this.announce(this.getMessages().updatedNode.replace('{label}', updated.label || updated.id));
    return cloneFlowSnapshot({ nodes: [updated], edges: [], groups: [] }).nodes[0]!;
  }

  updateSequence(
    nextOrUpdater:
      | FlowSequenceDiagram
      | ((current: FlowSequenceDiagram) => FlowSequenceDiagram),
    opts: { recordHistory?: boolean } = {}
  ): FlowSequenceDiagram | null {
    if (this.destroyed || !this.isEditable() || !this.sequence) return null;
    const candidate =
      typeof nextOrUpdater === 'function' ? nextOrUpdater(this.sequence) : nextOrUpdater;
    const validation = validateFlowGraph({
      nodes: this.nodes,
      edges: this.edges,
      groups: this.groups,
      sequence: candidate,
    });
    if (!validation.valid) {
      const msg = validation.issues[0]?.message ?? 'Invalid sequence diagram update.';
      this.reportError(new Error(msg));
      return null;
    }
    if (opts.recordHistory !== false) {
      this.pushHistory();
    } else {
      this.bumpRevisionOnly();
    }
    const cloned = cloneFlowSnapshot({
      nodes: [],
      edges: [],
      groups: [],
      sequence: candidate,
    }).sequence!;
    this.sequence = cloned;
    this.options = { ...this.options, sequence: cloned };
    this.render();
    this.emitChange('edit', ['sequence']);
    return cloneFlowSnapshot({ nodes: [], edges: [], groups: [], sequence: cloned }).sequence!;
  }

  updateEdge(
    edgeId: string,
    patch: Partial<Omit<FlowEdge, 'id' | 'sourceNodeId' | 'targetNodeId'>>,
    opts: { recordHistory?: boolean } = {}
  ): FlowEdge | null {
    if (this.destroyed) return null;
    const existing = this.edges.find((e) => e.id === edgeId);
    if (!existing) return null;

    if (opts.recordHistory !== false) {
      this.pushHistory();
    } else {
      this.bumpRevisionOnly();
    }

    const updated: FlowEdge = {
      ...existing,
      ...patch,
      id: existing.id,
      sourceNodeId: existing.sourceNodeId,
      targetNodeId: existing.targetNodeId,
    };
    if ('label' in patch && !patch.label) delete updated.label;
    if ('sourceLabel' in patch && !patch.sourceLabel) delete updated.sourceLabel;
    if ('targetLabel' in patch && !patch.targetLabel) delete updated.targetLabel;
    if ('waypoints' in patch) {
      const clean = (patch.waypoints ?? [])
        .filter((w) => Number.isFinite(w.x) && Number.isFinite(w.y))
        .map((w) => ({ x: Math.round(w.x), y: Math.round(w.y) }));
      if (clean.length > 0) updated.waypoints = clean;
      else delete updated.waypoints;
    }

    this.edges = this.edges.map((e) => (e.id === edgeId ? updated : e));
    this.render();
    this.emitChange('edit', [edgeId]);
    this.announce(
      this.getMessages().updatedEdge.replace('{label}', updated.label || updated.id)
    );
    return cloneFlowSnapshot({ nodes: [], edges: [updated], groups: [] }).edges[0]!;
  }

  reconnectEdge(
    edgeId: string,
    endpoints: {
      sourceNodeId?: string;
      sourcePortId?: string;
      targetNodeId?: string;
      targetPortId?: string;
    },
    opts: { recordHistory?: boolean } = {}
  ): FlowReconnectEdgeResult {
    if (this.destroyed) return { ok: false, reason: 'Flow instance is destroyed.' };
    if (!this.isEditable()) return { ok: false, reason: 'Canvas is read-only.' };
    const existing = this.edges.find((e) => e.id === edgeId);
    if (!existing) return { ok: false, reason: `Unknown edge "${edgeId}".` };

    const nextSourceNodeId = endpoints.sourceNodeId ?? existing.sourceNodeId;
    const nextTargetNodeId = endpoints.targetNodeId ?? existing.targetNodeId;
    const nextSourcePortId =
      'sourcePortId' in endpoints
        ? (endpoints.sourcePortId || undefined)
        : existing.sourcePortId;
    const nextTargetPortId =
      'targetPortId' in endpoints
        ? (endpoints.targetPortId || undefined)
        : existing.targetPortId;

    const compat = canConnectPorts(
      this.nodes,
      this.edges,
      nextSourceNodeId,
      nextSourcePortId,
      nextTargetNodeId,
      nextTargetPortId,
      edgeId
    );
    if (!compat.compatible) {
      const reason = compat.reason ?? 'Ports are incompatible.';
      this.announce(this.getMessages().incompatiblePorts.replace('{reason}', reason));
      return { ok: false, reason };
    }

    if (opts.recordHistory !== false) {
      this.pushHistory();
    } else {
      this.bumpRevisionOnly();
    }

    const updated: FlowEdge = {
      ...existing,
      sourceNodeId: nextSourceNodeId,
      targetNodeId: nextTargetNodeId,
    };
    if (nextSourcePortId !== undefined) updated.sourcePortId = nextSourcePortId;
    else delete updated.sourcePortId;
    if (nextTargetPortId !== undefined) updated.targetPortId = nextTargetPortId;
    else delete updated.targetPortId;

    this.edges = this.edges.map((e) => (e.id === edgeId ? updated : e));
    this.selectedEdgeIds = new Set([edgeId]);
    this.selectedNodeIds.clear();
    this.render();
    this.emitChange('edit', [edgeId]);
    this.announce(this.getMessages().reconnectedEdge.replace('{label}', updated.label || updated.id));
    return {
      ok: true,
      edge: cloneFlowSnapshot({ nodes: [], edges: [updated], groups: [] }).edges[0],
    };
  }

  addNodePort(
    nodeId: string,
    portInput: Omit<FlowPort, 'id'> & { id?: string },
    opts: { recordHistory?: boolean } = {}
  ): FlowPort | null {
    if (this.destroyed || !this.isEditable()) return null;
    const existing = this.nodes.find((n) => n.id === nodeId);
    if (!existing) return null;
    if (existing.locked) {
      this.announce(this.getMessages().lockedNode.replace('{label}', existing.label));
      return null;
    }

    const currentPorts = existing.ports ?? [];
    const existingIds = new Set(currentPorts.map((p) => p.id));
    let portId = portInput.id?.trim() || `p${currentPorts.length + 1}`;
    let counter = currentPorts.length + 1;
    while (existingIds.has(portId)) {
      counter += 1;
      portId = `p${counter}`;
    }

    const created: FlowPort = {
      id: portId,
      direction: portInput.direction,
      ...(portInput.label ? { label: portInput.label } : {}),
      ...(portInput.side ? { side: portInput.side } : {}),
      ...(portInput.dataType ? { dataType: portInput.dataType } : {}),
      ...(typeof portInput.maxConnections === 'number' && portInput.maxConnections >= 1
        ? { maxConnections: Math.floor(portInput.maxConnections) }
        : {}),
    };

    if (opts.recordHistory !== false) {
      this.pushHistory();
    } else {
      this.bumpRevisionOnly();
    }

    this.nodes = this.nodes.map((n) =>
      n.id === nodeId ? { ...n, ports: [...(n.ports ?? []), created] } : n
    );
    this.render();
    this.emitChange('edit', [nodeId]);
    return { ...created };
  }

  updateNodePort(
    nodeId: string,
    portId: string,
    patch: Partial<Omit<FlowPort, 'id'>>,
    opts: { recordHistory?: boolean } = {}
  ): FlowPort | null {
    if (this.destroyed || !this.isEditable()) return null;
    const existingNode = this.nodes.find((n) => n.id === nodeId);
    if (!existingNode) return null;
    if (existingNode.locked) {
      this.announce(this.getMessages().lockedNode.replace('{label}', existingNode.label));
      return null;
    }
    const existingPort = existingNode.ports?.find((p) => p.id === portId);
    if (!existingPort) return null;

    if (opts.recordHistory !== false) {
      this.pushHistory();
    } else {
      this.bumpRevisionOnly();
    }

    const updatedPort: FlowPort = {
      ...existingPort,
      ...patch,
      id: existingPort.id,
    };
    if ('label' in patch && !patch.label) delete updatedPort.label;
    if ('side' in patch && !patch.side) delete updatedPort.side;
    if ('dataType' in patch && !patch.dataType) delete updatedPort.dataType;
    if ('maxConnections' in patch && (patch.maxConnections === undefined || patch.maxConnections < 1)) {
      delete updatedPort.maxConnections;
    }

    this.nodes = this.nodes.map((n) =>
      n.id === nodeId
        ? {
            ...n,
            ports: (n.ports ?? []).map((p) => (p.id === portId ? updatedPort : p)),
          }
        : n
    );
    this.render();
    this.emitChange('edit', [nodeId]);
    return { ...updatedPort };
  }

  removeNodePort(
    nodeId: string,
    portId: string,
    opts: { recordHistory?: boolean } = {}
  ): boolean {
    if (this.destroyed || !this.isEditable()) return false;
    const existingNode = this.nodes.find((n) => n.id === nodeId);
    if (!existingNode) return false;
    if (existingNode.locked) {
      this.announce(this.getMessages().lockedNode.replace('{label}', existingNode.label));
      return false;
    }
    if (!existingNode.ports?.some((p) => p.id === portId)) return false;

    if (opts.recordHistory !== false) {
      this.pushHistory();
    } else {
      this.bumpRevisionOnly();
    }

    const nextPorts = (existingNode.ports ?? []).filter((p) => p.id !== portId);
    this.nodes = this.nodes.map((n) =>
      n.id === nodeId ? { ...n, ports: nextPorts.length > 0 ? nextPorts : undefined } : n
    );
    this.edges = this.edges.map((e) => {
      let next = e;
      if (e.sourceNodeId === nodeId && e.sourcePortId === portId) {
        next = { ...next };
        delete next.sourcePortId;
      }
      if (e.targetNodeId === nodeId && e.targetPortId === portId) {
        next = { ...next };
        delete next.targetPortId;
      }
      return next;
    });
    this.render();
    this.emitChange('edit', [nodeId]);
    return true;
  }

  applyGraphSnapshot(
    snapshot: Partial<FlowSnapshot> & { direction?: FlowLayoutDirection },
    opts: { recordHistory?: boolean; action?: FlowChangeAction; preserveSelection?: boolean } = {}
  ): void {
    if (this.destroyed) return;
    if (opts.recordHistory !== false) {
      this.pushHistory();
    } else {
      this.bumpRevisionOnly();
    }

    const cloned = cloneFlowSnapshot({
      nodes: snapshot.nodes ?? this.nodes,
      edges: snapshot.edges ?? this.edges,
      groups: snapshot.groups ?? this.groups,
      layoutMode: 'layoutMode' in snapshot ? snapshot.layoutMode : this.layoutMode,
      direction: snapshot.direction ?? this.getDirection(),
      diagramKind: 'diagramKind' in snapshot ? snapshot.diagramKind : this.diagramKind,
      sequence: 'sequence' in snapshot ? snapshot.sequence : this.sequence,
      gitGraph: 'gitGraph' in snapshot ? snapshot.gitGraph : this.gitGraph,
      timeline: 'timeline' in snapshot ? snapshot.timeline : this.timeline,
      journey: 'journey' in snapshot ? snapshot.journey : this.journey,
      packet: 'packet' in snapshot ? snapshot.packet : this.packet,
      quadrant: 'quadrant' in snapshot ? snapshot.quadrant : this.quadrant,
      timing: 'timing' in snapshot ? snapshot.timing : this.timing,
    });

    this.nodes = cloned.nodes;
    this.edges = cloned.edges;
    this.groups = cloned.groups;
    this.layoutMode = cloned.layoutMode;
    this.diagramKind = cloned.diagramKind;
    this.sequence = cloned.sequence;
    this.gitGraph = cloned.gitGraph;
    this.timeline = cloned.timeline;
    this.journey = cloned.journey;
    this.packet = cloned.packet;
    this.quadrant = cloned.quadrant;
    this.timing = cloned.timing;
    if (snapshot.direction) {
      this.options = { ...this.options, direction: snapshot.direction };
    }

    const prevSelectedNodes = [...this.selectedNodeIds];
    const prevSelectedEdges = [...this.selectedEdgeIds];
    if (opts.preserveSelection !== false) {
      const nodeSet = new Set(this.nodes.map((n) => n.id));
      const edgeSet = new Set(this.edges.map((e) => e.id));
      this.selectedNodeIds = new Set(prevSelectedNodes.filter((id) => nodeSet.has(id)));
      this.selectedEdgeIds = new Set(prevSelectedEdges.filter((id) => edgeSet.has(id)));
    } else {
      this.selectedNodeIds.clear();
      this.selectedEdgeIds.clear();
    }

    this.render();
    const selectionChanged =
      prevSelectedNodes.length !== this.selectedNodeIds.size ||
      prevSelectedEdges.length !== this.selectedEdgeIds.size;
    if (selectionChanged) {
      this.options.onSelect?.({
        nodeIds: [...this.selectedNodeIds],
        edgeIds: [...this.selectedEdgeIds],
      });
    }
    this.emitChange(opts.action ?? 'dsl', this.nodes.map((n) => n.id));
  }

  update(nextOptions: Partial<PallattuFlowOptions>): void {
    if (this.destroyed) return;
    const wasFocusedInside = this.isFocusInsideRoot();
    const prevNodes = this.options.nodes;
    const prevEdges = this.options.edges;
    const prevGroups = this.options.groups;
    const prevSequence = this.options.sequence;
    const prevGitGraph = this.options.gitGraph;
    const prevTimeline = this.options.timeline;
    const prevJourney = this.options.journey;
    const prevPacket = this.options.packet;
    const prevQuadrant = this.options.quadrant;
    const prevTiming = this.options.timing;
    const prevLayoutMode = this.options.layoutMode;
    const prevDiagramKind = this.options.diagramKind;
    const prevZoom = this.viewport.zoom;

    const nodesChanged = Boolean(nextOptions.nodes && nextOptions.nodes !== prevNodes);
    const edgesChanged = Boolean(nextOptions.edges && nextOptions.edges !== prevEdges);
    const groupsChanged = Boolean(nextOptions.groups && nextOptions.groups !== prevGroups);
    const specialChanged =
      ('sequence' in nextOptions && nextOptions.sequence !== prevSequence) ||
      ('gitGraph' in nextOptions && nextOptions.gitGraph !== prevGitGraph) ||
      ('timeline' in nextOptions && nextOptions.timeline !== prevTimeline) ||
      ('journey' in nextOptions && nextOptions.journey !== prevJourney) ||
      ('packet' in nextOptions && nextOptions.packet !== prevPacket) ||
      ('quadrant' in nextOptions && nextOptions.quadrant !== prevQuadrant) ||
      ('timing' in nextOptions && nextOptions.timing !== prevTiming) ||
      ('layoutMode' in nextOptions && nextOptions.layoutMode !== prevLayoutMode) ||
      ('diagramKind' in nextOptions && nextOptions.diagramKind !== prevDiagramKind);

    const incomingHasSpecial = Boolean(
      nextOptions.sequence ||
        nextOptions.gitGraph ||
        nextOptions.timeline ||
        nextOptions.journey ||
        nextOptions.packet ||
        nextOptions.quadrant ||
        nextOptions.timing
    );
    const switchedFromSpecialToOrdinary =
      !incomingHasSpecial &&
      (nodesChanged || edgesChanged || groupsChanged) &&
      (nextOptions.nodes?.length ?? 0) > 0 &&
      Boolean(
        this.sequence ||
          this.gitGraph ||
          this.timeline ||
          this.journey ||
          this.packet ||
          this.quadrant ||
          this.timing
      );

    this.options = { ...this.options, ...nextOptions };
    if (switchedFromSpecialToOrdinary) {
      this.options.sequence = undefined;
      this.options.gitGraph = undefined;
      this.options.timeline = undefined;
      this.options.journey = undefined;
      this.options.packet = undefined;
      this.options.quadrant = undefined;
      this.options.timing = undefined;
    }

    if ('documentId' in nextOptions) this.documentId = nextOptions.documentId;
    if ('documentTitle' in nextOptions) this.documentTitle = nextOptions.documentTitle;
    if ('documentMetadata' in nextOptions) {
      this.documentMetadata = nextOptions.documentMetadata
        ? { ...nextOptions.documentMetadata }
        : undefined;
    }

    let selectionChanged = false;
    if (nodesChanged || edgesChanged || groupsChanged || specialChanged) {
      const resolveSpecial = <K extends 'sequence' | 'gitGraph' | 'timeline' | 'journey' | 'packet' | 'quadrant' | 'timing'>(
        key: K,
        current: PallattuFlowOptions[K]
      ): PallattuFlowOptions[K] => {
        if (switchedFromSpecialToOrdinary) return undefined;
        return key in nextOptions ? (nextOptions[key] as PallattuFlowOptions[K]) : current;
      };
      const snap = cloneFlowSnapshot({
        nodes: nextOptions.nodes ?? this.nodes,
        edges: nextOptions.edges ?? this.edges,
        groups: nextOptions.groups ?? this.groups,
        sequence: resolveSpecial('sequence', this.sequence),
        gitGraph: resolveSpecial('gitGraph', this.gitGraph),
        timeline: resolveSpecial('timeline', this.timeline),
        journey: resolveSpecial('journey', this.journey),
        packet: resolveSpecial('packet', this.packet),
        quadrant: resolveSpecial('quadrant', this.quadrant),
        timing: resolveSpecial('timing', this.timing),
        layoutMode: 'layoutMode' in nextOptions ? nextOptions.layoutMode : this.layoutMode,
        direction: nextOptions.direction ?? this.getDirection(),
        diagramKind: 'diagramKind' in nextOptions ? nextOptions.diagramKind : this.diagramKind,
      });
      this.nodes = snap.nodes;
      this.edges = snap.edges;
      this.groups = snap.groups;
      this.sequence = snap.sequence;
      this.gitGraph = snap.gitGraph;
      this.timeline = snap.timeline;
      this.journey = snap.journey;
      this.packet = snap.packet;
      this.quadrant = snap.quadrant;
      this.timing = snap.timing;
      this.layoutMode = snap.layoutMode;
      this.diagramKind = snap.diagramKind;
      this.history.clear();
      this.undoRevisions = [];
      this.redoRevisions = [];
      this.revision = 0;
      this.savedRevision = 0;
      this.lastEmittedDirty = false;

      const prevSelectedNodes = [...this.selectedNodeIds];
      const prevSelectedEdges = [...this.selectedEdgeIds];
      const nodeSet = new Set(this.nodes.map((n) => n.id));
      const edgeSet = new Set(this.edges.map((e) => e.id));
      this.selectedNodeIds = new Set(prevSelectedNodes.filter((id) => nodeSet.has(id)));
      this.selectedEdgeIds = new Set(prevSelectedEdges.filter((id) => edgeSet.has(id)));
      selectionChanged =
        prevSelectedNodes.length !== this.selectedNodeIds.size ||
        prevSelectedEdges.length !== this.selectedEdgeIds.size;
    }

    if (nextOptions.viewport) {
      this.viewport = {
        x: nextOptions.viewport.x ?? this.viewport.x,
        y: nextOptions.viewport.y ?? this.viewport.y,
        zoom: this.clampZoom(nextOptions.viewport.zoom ?? this.viewport.zoom),
      };
    }

    const clampedZoom = this.clampZoom(this.viewport.zoom);
    const zoomClamped = clampedZoom !== this.viewport.zoom;
    if (zoomClamped) {
      this.viewport = { ...this.viewport, zoom: clampedZoom };
    }

    if ('showMinimap' in nextOptions) {
      this.minimapVisible = nextOptions.showMinimap ?? true;
    }

    this.render();
    this.restoreFocusIfLost(wasFocusedInside);
    if (selectionChanged) {
      this.options.onSelect?.({
        nodeIds: [...this.selectedNodeIds],
        edgeIds: [...this.selectedEdgeIds],
      });
    }
    if (zoomClamped || (nextOptions.viewport && this.viewport.zoom !== prevZoom)) {
      this.options.onViewportChange?.({ ...this.viewport });
    }
  }

  getState(): PallattuFlowState {
    const snap = cloneFlowSnapshot({
      nodes: this.nodes,
      edges: this.edges,
      groups: this.groups,
      sequence: this.sequence,
      gitGraph: this.gitGraph,
      timeline: this.timeline,
      journey: this.journey,
      packet: this.packet,
      quadrant: this.quadrant,
      timing: this.timing,
      layoutMode: this.layoutMode,
    });
    return {
      nodes: snap.nodes,
      edges: snap.edges,
      groups: snap.groups,
      ...(snap.sequence ? { sequence: snap.sequence } : {}),
      ...(snap.gitGraph ? { gitGraph: snap.gitGraph } : {}),
      ...(snap.timeline ? { timeline: snap.timeline } : {}),
      ...(snap.journey ? { journey: snap.journey } : {}),
      ...(snap.packet ? { packet: snap.packet } : {}),
      ...(snap.quadrant ? { quadrant: snap.quadrant } : {}),
      ...(snap.timing ? { timing: snap.timing } : {}),
      ...(snap.layoutMode ? { layoutMode: snap.layoutMode } : {}),
      direction: this.getDirection(),
      ...(this.diagramKind ? { diagramKind: this.diagramKind } : {}),
      ...(this.documentId ? { documentId: this.documentId } : {}),
      ...(this.documentTitle ? { documentTitle: this.documentTitle } : {}),
      ...(this.documentMetadata ? { documentMetadata: { ...this.documentMetadata } } : {}),
      dirty: this.isDirty(),
      findPanelOpen: this.findPanelOpen,
      searchQuery: this.searchQuery,
      activeTrace: this.activeTrace ? { ...this.activeTrace, nodeIds: [...this.activeTrace.nodeIds], edgeIds: [...this.activeTrace.edgeIds], edges: this.activeTrace.edges.map((e) => ({ ...e })) } : null,
      viewport: { ...this.viewport },
      showMinimap: this.minimapVisible,
      fullscreen: this.fullscreen,
      selectedNodeIds: [...this.selectedNodeIds],
      selectedEdgeIds: [...this.selectedEdgeIds],
      canUndo: this.history.canUndo(),
      canRedo: this.history.canRedo(),
    };
  }

  isMinimapVisible(): boolean {
    return this.minimapVisible;
  }

  setMinimapVisible(visible: boolean): void {
    if (this.destroyed || this.minimapVisible === visible) return;
    this.minimapVisible = visible;
    this.render();
    this.announce(visible ? this.getMessages().minimapShown : this.getMessages().minimapHidden);
  }

  toggleMinimap(): boolean {
    this.setMinimapVisible(!this.minimapVisible);
    return this.minimapVisible;
  }

  isTextViewVisible(): boolean {
    return this.textViewVisible;
  }

  setTextViewVisible(visible: boolean): void {
    if (this.destroyed || this.textViewVisible === visible) return;
    this.textViewVisible = visible;
    this.render();
    this.announce(visible ? this.getMessages().textViewShown : this.getMessages().textViewHidden);
  }

  toggleTextView(): boolean {
    this.setTextViewVisible(!this.textViewVisible);
    return this.textViewVisible;
  }

  isFullscreen(): boolean {
    return this.fullscreen;
  }

  setFullscreen(active: boolean): void {
    if (this.destroyed || this.fullscreen === active) return;
    this.fullscreen = active;
    const doc = this.dom.root.ownerDocument;
    if (active) {
      doc.addEventListener('keydown', this.onDocEscape);
    } else {
      doc.removeEventListener('keydown', this.onDocEscape);
    }
    this.render();
    this.fitView();
    this.announce(active ? this.getMessages().fullscreenEntered : this.getMessages().fullscreenExited);
    this.options.onFullscreenChange?.(active);
  }

  toggleFullscreen(): boolean {
    this.setFullscreen(!this.fullscreen);
    return this.fullscreen;
  }

  setViewport(next: Partial<FlowViewport>): void {
    if (this.destroyed) return;
    this.viewport = {
      x: next.x ?? this.viewport.x,
      y: next.y ?? this.viewport.y,
      zoom: this.clampZoom(next.zoom ?? this.viewport.zoom),
    };
    this.renderViewportOnly();
    this.options.onViewportChange?.({ ...this.viewport });
  }

  zoomBy(factor: number, focalClientPoint?: FlowPoint): void {
    if (this.destroyed) return;
    const prevZoom = this.viewport.zoom;
    const nextZoom = this.clampZoom(prevZoom * factor);
    if (nextZoom === prevZoom) return;

    const vpRect = this.dom.viewport.getBoundingClientRect();
    const focalLocal = focalClientPoint
      ? { x: focalClientPoint.x - vpRect.left, y: focalClientPoint.y - vpRect.top }
      : { x: Math.max(200, vpRect.width) / 2, y: Math.max(150, vpRect.height) / 2 };

    const worldX = (focalLocal.x - this.viewport.x) / prevZoom;
    const worldY = (focalLocal.y - this.viewport.y) / prevZoom;
    this.setViewport({
      zoom: nextZoom,
      x: focalLocal.x - worldX * nextZoom,
      y: focalLocal.y - worldY * nextZoom,
    });
    this.announce(this.getMessages().zoomChanged.replace('{percent}', String(Math.round(nextZoom * 100))));
  }

  zoomIn(): void {
    this.zoomBy(1.15);
  }

  zoomOut(): void {
    this.zoomBy(1 / 1.15);
  }

  fitView(padding = 36): void {
    if (this.destroyed) return;
    const slice = this.getSpecialSlice();
    const special = resolveFlowSpecialRenderer(slice, this.instanceRenderers);
    const bounds = special
      ? special.computeBounds(slice)
      : computeGraphBounds(this.nodes, this.groups, DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT, {
          layoutMode: this.layoutMode,
          direction: this.getDirection(),
          edges: this.edges,
        });
    const rect = this.dom.viewport.getBoundingClientRect();
    const viewW = Math.max(240, rect.width);
    const viewH = Math.max(180, rect.height);
    const scaleX = (viewW - padding * 2) / Math.max(1, bounds.width);
    const scaleY = (viewH - padding * 2) / Math.max(1, bounds.height);
    const zoom = this.clampZoom(Math.min(1, scaleX, scaleY));
    const centerX = bounds.x + bounds.width / 2;
    const centerY = bounds.y + bounds.height / 2;
    this.setViewport({
      zoom,
      x: viewW / 2 - centerX * zoom,
      y: viewH / 2 - centerY * zoom,
    });
    this.announce(this.getMessages().zoomChanged.replace('{percent}', String(Math.round(zoom * 100))));
  }

  autoLayout(options: FlowAutoLayoutOptions = {}): void {
    if (this.destroyed || !this.isEditable() || hasSpecialDiagram(this.getSpecialSlice())) return;
    const laidOut = autoLayoutFlowGraph(
      this.nodes,
      this.edges,
      {
        direction: this.getDirection(),
        layoutMode: this.layoutMode,
        ...options,
      },
      this.groups
    );
    const moved = laidOut.nodes.some((next, idx) => {
      const prev = this.nodes[idx];
      return !prev || next.x !== prev.x || next.y !== prev.y;
    });
    if (!moved) {
      const firstLocked = this.nodes.find((n) => n.locked);
      if (firstLocked) {
        this.announce(this.getMessages().lockedNode.replace('{label}', firstLocked.label));
      }
      return;
    }
    this.pushHistory();
    this.nodes = laidOut.nodes;
    this.render();
    this.fitView();
    this.emitChange('layout', this.nodes.map((n) => n.id));
    this.announce(this.getMessages().layoutApplied);
  }

  selectNodes(ids: string[]): void {
    if (this.destroyed) return;
    this.applySelection(ids, []);
  }

  selectEdges(ids: string[]): void {
    if (this.destroyed) return;
    this.applySelection([], ids);
  }

  clearSelection(): void {
    if (this.destroyed) return;
    this.applySelection([], []);
  }

  undo(): boolean {
    if (this.destroyed || !this.isEditable()) return false;
    const wasFocusedInside = this.isFocusInsideRoot();
    const prev = this.history.undo(this.captureSnapshot());
    if (!prev) return false;
    this.redoRevisions.push(this.revision);
    this.revision = this.undoRevisions.pop() ?? this.revision;
    const hadSelection = this.selectedNodeIds.size > 0 || this.selectedEdgeIds.size > 0;
    this.nodes = prev.nodes;
    this.edges = prev.edges;
    this.groups = prev.groups;
    this.layoutMode = prev.layoutMode;
    this.diagramKind = prev.diagramKind;
    if (prev.direction) {
      this.options = { ...this.options, direction: prev.direction };
    }
    this.sequence = prev.sequence;
    this.gitGraph = prev.gitGraph;
    this.timeline = prev.timeline;
    this.journey = prev.journey;
    this.packet = prev.packet;
    this.quadrant = prev.quadrant;
    this.timing = prev.timing;
    this.selectedNodeIds.clear();
    this.selectedEdgeIds.clear();
    this.render();
    this.restoreFocusIfLost(wasFocusedInside);
    if (hadSelection) {
      this.options.onSelect?.({ nodeIds: [], edgeIds: [] });
    }
    this.emitChange('undo', this.nodes.map((n) => n.id));
    this.announce(this.getMessages().undone);
    return true;
  }

  redo(): boolean {
    if (this.destroyed || !this.isEditable()) return false;
    const wasFocusedInside = this.isFocusInsideRoot();
    const next = this.history.redo(this.captureSnapshot());
    if (!next) return false;
    this.undoRevisions.push(this.revision);
    if (this.undoRevisions.length > 100) this.undoRevisions.shift();
    this.revision = this.redoRevisions.pop() ?? ++this.nextRevision;
    const hadSelection = this.selectedNodeIds.size > 0 || this.selectedEdgeIds.size > 0;
    this.nodes = next.nodes;
    this.edges = next.edges;
    this.groups = next.groups;
    this.layoutMode = next.layoutMode;
    this.diagramKind = next.diagramKind;
    if (next.direction) {
      this.options = { ...this.options, direction: next.direction };
    }
    this.sequence = next.sequence;
    this.gitGraph = next.gitGraph;
    this.timeline = next.timeline;
    this.journey = next.journey;
    this.packet = next.packet;
    this.quadrant = next.quadrant;
    this.timing = next.timing;
    this.selectedNodeIds.clear();
    this.selectedEdgeIds.clear();
    this.render();
    this.restoreFocusIfLost(wasFocusedInside);
    if (hadSelection) {
      this.options.onSelect?.({ nodeIds: [], edgeIds: [] });
    }
    this.emitChange('redo', this.nodes.map((n) => n.id));
    this.announce(this.getMessages().redone);
    return true;
  }

  isDirty(): boolean {
    return this.revision !== this.savedRevision;
  }

  markSaved(): void {
    if (this.destroyed) return;
    this.savedRevision = this.revision;
    this.syncDirtyState();
  }

  exportDocument(opts: { includeViewport?: boolean } = {}): FlowGraphConfig {
    const snap = cloneFlowSnapshot(this.captureSnapshot());
    const cfg: FlowGraphConfig = {
      schemaVersion: 1,
      ...(this.documentId ? { id: this.documentId } : {}),
      ...(this.documentTitle ? { title: this.documentTitle } : {}),
      direction: this.getDirection(),
      ...(this.layoutMode ? { layoutMode: this.layoutMode } : {}),
      ...(this.diagramKind ? { diagramKind: this.diagramKind } : {}),
      ...(this.documentMetadata ? { metadata: { ...this.documentMetadata } } : {}),
      ...(opts.includeViewport ? { viewport: { ...this.viewport } } : {}),
      nodes: snap.nodes,
      edges: snap.edges,
      ...(snap.groups.length > 0 ? { groups: snap.groups } : {}),
      ...(snap.sequence ? { sequence: snap.sequence } : {}),
      ...(snap.gitGraph ? { gitGraph: snap.gitGraph } : {}),
      ...(snap.timeline ? { timeline: snap.timeline } : {}),
      ...(snap.journey ? { journey: snap.journey } : {}),
      ...(snap.packet ? { packet: snap.packet } : {}),
      ...(snap.quadrant ? { quadrant: snap.quadrant } : {}),
      ...(snap.timing ? { timing: snap.timing } : {}),
    };
    return cloneFlowConfig(cfg);
  }

  exportJson(opts: { includeViewport?: boolean; indent?: number } = {}): string {
    try {
      const doc = this.exportDocument({ includeViewport: opts.includeViewport });
      const raw = serializeFlowConfig(doc);
      if (typeof opts.indent === 'number' && opts.indent > 0) {
        return JSON.stringify(JSON.parse(raw), null, opts.indent);
      }
      return raw;
    } catch (err) {
      throw this.reportError(err);
    }
  }

  downloadJson(
    filename = 'pallattu-flow.json',
    opts: { includeViewport?: boolean; indent?: number } = {}
  ): string {
    const json = this.exportJson(opts);
    if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const doc = this.dom.root.ownerDocument;
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = doc.createElement('a');
      link.href = url;
      link.download = filename;
      link.style.display = 'none';
      (doc.body ?? doc.documentElement).appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 0);
    }
    return json;
  }

  importDocument(
    input: string | FlowGraphConfig,
    opts: { recordHistory?: boolean; restoreViewport?: boolean } = {}
  ): FlowJsonImportPreviewResult {
    if (this.destroyed) {
      return {
        ok: false,
        error: 'Flow instance is destroyed.',
        issues: [{ path: '', code: 'DESTROYED', message: 'Flow instance is destroyed.' }],
      };
    }

    const preview: FlowJsonImportPreviewResult =
      typeof input === 'string'
        ? previewFlowJsonImport(input)
        : (() => {
            try {
              return { ok: true as const, config: parseFlowConfig(input) };
            } catch (err) {
              const message = err instanceof Error ? err.message : 'Invalid flow config.';
              const issues =
                err && typeof err === 'object' && 'issues' in err && Array.isArray((err as { issues: unknown }).issues)
                  ? ((err as { issues: FlowJsonImportPreviewResult extends { ok: false; issues: infer I } ? I : never }).issues)
                  : [{ path: '', code: 'INVALID_CONFIG', message }];
              return { ok: false as const, error: message, issues };
            }
          })();

    if (!preview.ok) {
      this.reportError(new Error(preview.error));
      return preview;
    }

    const cfg = preview.config;
    if (opts.recordHistory) {
      this.pushHistory();
    } else {
      this.history.clear();
      this.undoRevisions = [];
      this.redoRevisions = [];
      this.revision = 0;
      this.savedRevision = 0;
    }

    const snap = cloneFlowSnapshot({
      nodes: cfg.nodes,
      edges: cfg.edges,
      groups: cfg.groups ?? [],
      direction: cfg.direction ?? this.getDirection(),
      layoutMode: cfg.layoutMode,
      diagramKind: cfg.diagramKind,
      sequence: cfg.sequence,
      gitGraph: cfg.gitGraph,
      timeline: cfg.timeline,
      journey: cfg.journey,
      packet: cfg.packet,
      quadrant: cfg.quadrant,
      timing: cfg.timing,
    });

    this.nodes = snap.nodes;
    this.edges = snap.edges;
    this.groups = snap.groups;
    this.layoutMode = snap.layoutMode;
    this.diagramKind = cfg.diagramKind ?? snap.diagramKind;
    this.sequence = snap.sequence;
    this.gitGraph = snap.gitGraph;
    this.timeline = snap.timeline;
    this.journey = snap.journey;
    this.packet = snap.packet;
    this.quadrant = snap.quadrant;
    this.timing = snap.timing;
    this.documentId = cfg.id;
    this.documentTitle = cfg.title;
    this.documentMetadata = cfg.metadata ? { ...cfg.metadata } : undefined;
    if (cfg.direction) {
      this.options = { ...this.options, direction: cfg.direction };
    }
    this.selectedNodeIds.clear();
    this.selectedEdgeIds.clear();
    this.searchQuery = '';
    this.searchMatches = [];
    this.highlightedNodeIds.clear();
    this.highlightedEdgeIds.clear();
    this.activeTrace = null;

    if (cfg.viewport && opts.restoreViewport !== false) {
      this.viewport = {
        x: cfg.viewport.x,
        y: cfg.viewport.y,
        zoom: this.clampZoom(cfg.viewport.zoom),
      };
    }

    this.render();
    this.emitChange('api', this.nodes.map((n) => n.id));
    if (cfg.viewport && opts.restoreViewport !== false) {
      this.options.onViewportChange?.({ ...this.viewport });
    }
    return { ok: true, config: this.exportDocument({ includeViewport: Boolean(cfg.viewport) }) };
  }

  setFindPanelVisible(visible: boolean): void {
    if (this.destroyed || this.findPanelOpen === visible) return;
    if (visible && !this.savedViewportBeforeSearch) {
      this.savedViewportBeforeSearch = { ...this.viewport };
    }
    this.findPanelOpen = visible;
    this.render();
  }

  toggleFindPanel(): boolean {
    this.setFindPanelVisible(!this.findPanelOpen);
    return this.findPanelOpen;
  }

  searchNodes(query: string): FlowNodeSearchMatch[] {
    if (this.destroyed) return [];
    if (!this.savedViewportBeforeSearch) {
      this.savedViewportBeforeSearch = { ...this.viewport };
    }
    this.searchQuery = query;
    this.searchMatches = searchFlowNodes(this.nodes, query);
    this.activeTrace = null;
    this.highlightedEdgeIds.clear();
    this.highlightedNodeIds = new Set(this.searchMatches.map((m) => m.nodeId));
    this.render();
    return this.searchMatches.map((m) => ({ ...m, matchedIn: [...m.matchedIn] }));
  }

  focusSearchResult(nodeId: string): boolean {
    if (this.destroyed) return false;
    const node = this.nodes.find((n) => n.id === nodeId);
    if (!node) return false;
    if (!this.savedViewportBeforeSearch) {
      this.savedViewportBeforeSearch = { ...this.viewport };
    }
    const { width: nw, height: nh } = resolveNodeSize(node, DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT);
    const rect = this.dom.viewport.getBoundingClientRect();
    const viewW = rect.width > 0 ? rect.width : 640;
    const viewH = rect.height > 0 ? rect.height : 420;
    const zoom = Math.max(0.1, this.viewport.zoom || 1);
    const cx = node.x + nw / 2;
    const cy = node.y + nh / 2;
    this.setViewport({
      x: Math.round(viewW / 2 - cx * zoom),
      y: Math.round(viewH / 2 - cy * zoom),
      zoom,
    });
    this.applySelection([nodeId], []);
    this.focusNode(nodeId);
    return true;
  }

  traceDependencies(
    nodeId: string,
    direction: FlowTraceDirection = 'both'
  ): FlowDependencyTrace {
    if (this.destroyed) {
      return { originNodeId: nodeId, direction, nodeIds: [], edgeIds: [], edges: [], summaryText: '' };
    }
    if (!this.savedViewportBeforeSearch) {
      this.savedViewportBeforeSearch = { ...this.viewport };
    }
    const trace = traceFlowDependencies(this.nodes, this.edges, nodeId, direction);
    this.activeTrace = trace;
    this.highlightedNodeIds = new Set(trace.nodeIds);
    this.highlightedEdgeIds = new Set(trace.edgeIds);
    this.render();
    this.announce(trace.summaryText);
    return {
      ...trace,
      nodeIds: [...trace.nodeIds],
      edgeIds: [...trace.edgeIds],
      edges: trace.edges.map((e) => ({ ...e })),
    };
  }

  clearHighlight(): void {
    if (this.destroyed) return;
    this.searchQuery = '';
    this.searchMatches = [];
    this.activeTrace = null;
    this.highlightedNodeIds.clear();
    this.highlightedEdgeIds.clear();
    this.render();
  }

  restoreViewportBeforeSearch(): boolean {
    if (this.destroyed || !this.savedViewportBeforeSearch) return false;
    const prev = this.savedViewportBeforeSearch;
    this.savedViewportBeforeSearch = null;
    this.setViewport(prev);
    this.render();
    this.announce(this.getMessages().restoredView);
    return true;
  }

  copySelection(): number {
    if (this.destroyed || this.selectedNodeIds.size === 0) return 0;
    const payload = extractFlowClipboardSelection(this.nodes, this.edges, this.selectedNodeIds);
    if (!payload) return 0;
    this.clipboard = payload;
    this.announce(this.getMessages().copiedSelection.replace('{count}', String(payload.nodes.length)));
    return payload.nodes.length;
  }

  pasteClipboard(offset?: FlowPoint): FlowNode[] {
    if (this.destroyed || !this.isEditable() || !this.clipboard) return [];
    const result = instantiateFlowClipboardPaste(this.clipboard, this.nodes, this.edges, {
      offset,
      snapToGrid: this.options.snapToGrid ?? true,
      gridSize: this.options.gridSize ?? 16,
    });
    if (result.nodes.length === 0) return [];
    this.clipboard = { ...this.clipboard, pasteCount: result.nextPasteCount };
    this.pushHistory();
    this.nodes = [...this.nodes, ...result.nodes];
    this.edges = [...this.edges, ...result.edges];
    this.selectedNodeIds = new Set(result.nodes.map((n) => n.id));
    this.selectedEdgeIds.clear();
    this.render();
    this.options.onSelect?.({ nodeIds: [...this.selectedNodeIds], edgeIds: [] });
    this.emitChange('add', result.nodes.map((n) => n.id));
    this.announce(this.getMessages().pastedSelection.replace('{count}', String(result.nodes.length)));
    if (result.nodes[0]) {
      this.focusNode(result.nodes[0].id);
    }
    return cloneFlowSnapshot({ nodes: result.nodes, edges: [], groups: [] }).nodes;
  }

  duplicateSelection(offset?: FlowPoint): FlowNode[] {
    if (this.destroyed || !this.isEditable() || this.selectedNodeIds.size === 0) return [];
    const snapshotPayload = extractFlowClipboardSelection(this.nodes, this.edges, this.selectedNodeIds);
    if (!snapshotPayload) return [];
    const result = instantiateFlowClipboardPaste(snapshotPayload, this.nodes, this.edges, {
      offset,
      snapToGrid: this.options.snapToGrid ?? true,
      gridSize: this.options.gridSize ?? 16,
    });
    if (result.nodes.length === 0) return [];
    this.pushHistory();
    this.nodes = [...this.nodes, ...result.nodes];
    this.edges = [...this.edges, ...result.edges];
    this.selectedNodeIds = new Set(result.nodes.map((n) => n.id));
    this.selectedEdgeIds.clear();
    this.render();
    this.options.onSelect?.({ nodeIds: [...this.selectedNodeIds], edgeIds: [] });
    this.emitChange('add', result.nodes.map((n) => n.id));
    this.announce(this.getMessages().duplicatedSelection.replace('{count}', String(result.nodes.length)));
    if (result.nodes[0]) {
      this.focusNode(result.nodes[0].id);
    }
    return cloneFlowSnapshot({ nodes: result.nodes, edges: [], groups: [] }).nodes;
  }

  createGroupFromSelection(opts: {
    id?: string;
    label?: string;
    variant?: FlowGroup['variant'];
    parentGroupId?: string;
  } = {}): FlowGroup | null {
    if (this.destroyed || !this.isEditable() || this.selectedNodeIds.size === 0) return null;
    const res = createGroupFromSelection(this.nodes, this.groups, this.selectedNodeIds, opts);
    if (!res) return null;
    this.pushHistory();
    this.nodes = res.nodes;
    this.groups = res.groups;
    this.render();
    this.emitChange('edit', [res.group.id, ...this.selectedNodeIds]);
    this.announce(this.getMessages().groupCreated.replace('{label}', res.group.label));
    return { ...res.group };
  }

  renameGroup(groupId: string, label: string, opts: { recordHistory?: boolean } = {}): FlowGroup | null {
    if (this.destroyed || !this.isEditable()) return null;
    const nextGroups = renameFlowGroup(this.groups, groupId, label);
    if (!nextGroups) return null;
    if (opts.recordHistory !== false) this.pushHistory();
    else this.bumpRevisionOnly();
    this.groups = nextGroups;
    this.render();
    this.emitChange('edit', [groupId]);
    return { ...nextGroups.find((g) => g.id === groupId)! };
  }

  nestGroup(
    groupId: string,
    parentGroupId: string | undefined
  ): { ok: true; group: FlowGroup } | { ok: false; reason: string } {
    if (this.destroyed || !this.isEditable()) {
      return { ok: false, reason: 'Flow instance is not editable.' };
    }
    const res = nestFlowGroup(this.groups, groupId, parentGroupId);
    if (!res.ok) {
      this.announce(res.reason);
      return res;
    }
    this.pushHistory();
    this.groups = res.groups;
    this.render();
    this.emitChange('edit', [groupId]);
    return { ok: true, group: { ...this.groups.find((g) => g.id === groupId)! } };
  }

  setGroupCollapsed(groupId: string, collapsed: boolean): boolean {
    if (this.destroyed) return false;
    const nextGroups = setFlowGroupCollapsed(this.groups, groupId, collapsed);
    if (!nextGroups) return false;
    const target = nextGroups.find((g) => g.id === groupId);
    this.pushHistory();
    this.groups = nextGroups;
    this.render();
    this.emitChange('edit', [groupId]);
    if (target) {
      this.announce(
        (collapsed ? this.getMessages().groupCollapsed : this.getMessages().groupExpanded).replace(
          '{label}',
          target.label
        )
      );
    }
    return true;
  }

  toggleGroupCollapsed(groupId: string): boolean {
    const grp = this.groups.find((g) => g.id === groupId);
    if (!grp) return false;
    return this.setGroupCollapsed(groupId, !grp.collapsed);
  }

  ungroup(groupId: string): boolean {
    if (this.destroyed || !this.isEditable()) return false;
    const existing = this.groups.find((g) => g.id === groupId);
    const res = ungroupNodes(this.nodes, this.groups, groupId);
    if (!res) return false;
    this.pushHistory();
    this.nodes = res.nodes;
    this.groups = res.groups;
    this.render();
    this.emitChange('edit', [groupId]);
    if (existing) {
      this.announce(this.getMessages().groupUngrouped.replace('{label}', existing.label));
    }
    return true;
  }

  moveNodeToGroup(nodeId: string, groupId: string | undefined): boolean {
    if (this.destroyed || !this.isEditable()) return false;
    const node = this.nodes.find((n) => n.id === nodeId);
    if (!node) return false;
    if (node.locked) {
      this.announce(this.getMessages().lockedNode.replace('{label}', node.label));
      return false;
    }
    const normalized = groupId || undefined;
    if (normalized && !this.groups.some((g) => g.id === normalized)) return false;
    this.pushHistory();
    this.nodes = this.nodes.map((n) => {
      if (n.id !== nodeId) return n;
      const copy = { ...n };
      if (normalized) copy.groupId = normalized;
      else delete copy.groupId;
      return copy;
    });
    this.render();
    this.emitChange('edit', [nodeId]);
    return true;
  }

  moveSelectionBetweenGroups(delta: -1 | 1): string[] {
    if (this.destroyed || !this.isEditable() || this.selectedNodeIds.size === 0) return [];
    const res = moveNodesBetweenGroups(this.nodes, this.groups, this.selectedNodeIds, delta);
    if (!res) return [];
    if (res.movedNodeIds.length === 0) {
      if (res.skippedLockedIds.length > 0) {
        const locked = this.nodes.find((n) => n.id === res.skippedLockedIds[0]);
        if (locked) this.announce(this.getMessages().lockedNode.replace('{label}', locked.label));
      }
      return [];
    }
    this.pushHistory();
    this.nodes = res.nodes;
    this.render();
    this.emitChange('edit', res.movedNodeIds);
    const firstMoved = this.nodes.find((n) => n.id === res.movedNodeIds[0]);
    const destGrp = this.groups.find((g) => g.id === firstMoved?.groupId);
    if (destGrp) {
      this.announce(
        this.getMessages().movedLane
          .replace('{count}', String(res.movedNodeIds.length))
          .replace('{label}', destGrp.label)
      );
    }
    return res.movedNodeIds;
  }

  setTransformPreview(rects: FlowRect[]): void {
    if (this.destroyed) return;
    this.previewRects = rects.map((r) => ({ ...r }));
    this.render();
  }

  clearTransformPreview(): void {
    if (this.destroyed || this.previewRects.length === 0) return;
    this.previewRects = [];
    this.render();
  }

  alignSelection(command: FlowAlignCommand): string[] {
    if (this.destroyed || !this.isEditable() || this.selectedNodeIds.size < 2) return [];
    const res = computeAlignedNodes(this.nodes, this.selectedNodeIds, command, {
      snapToGrid: this.options.snapToGrid ?? true,
      gridSize: this.options.gridSize ?? 16,
    });
    if (res.changedIds.length === 0) {
      if (res.skippedLockedIds.length > 0) {
        const locked = this.nodes.find((n) => n.id === res.skippedLockedIds[0]);
        if (locked) this.announce(this.getMessages().lockedNode.replace('{label}', locked.label));
      }
      return [];
    }
    this.previewRects = [];
    this.pushHistory();
    this.nodes = res.nodes;
    this.render();
    this.emitChange('edit', res.changedIds);
    this.announce(this.getMessages().alignedSelection.replace('{count}', String(res.changedIds.length)));
    return res.changedIds;
  }

  distributeSelection(axis: FlowDistributeAxis): string[] {
    if (this.destroyed || !this.isEditable() || this.selectedNodeIds.size < 3) return [];
    const res = computeDistributedNodes(this.nodes, this.selectedNodeIds, axis, {
      snapToGrid: this.options.snapToGrid ?? true,
      gridSize: this.options.gridSize ?? 16,
    });
    if (res.changedIds.length === 0) {
      if (res.skippedLockedIds.length > 0) {
        const locked = this.nodes.find((n) => n.id === res.skippedLockedIds[0]);
        if (locked) this.announce(this.getMessages().lockedNode.replace('{label}', locked.label));
      }
      return [];
    }
    this.previewRects = [];
    this.pushHistory();
    this.nodes = res.nodes;
    this.render();
    this.emitChange('edit', res.changedIds);
    this.announce(this.getMessages().distributedSelection.replace('{count}', String(res.changedIds.length)));
    return res.changedIds;
  }

  matchSelectionSize(
    mode: FlowMatchSizeMode,
    opts: { referenceNodeId?: string } = {}
  ): string[] {
    if (this.destroyed || !this.isEditable() || this.selectedNodeIds.size < 2) return [];
    const res = computeMatchedSizeNodes(this.nodes, this.selectedNodeIds, mode, {
      snapToGrid: this.options.snapToGrid ?? true,
      gridSize: this.options.gridSize ?? 16,
      referenceNodeId: opts.referenceNodeId,
    });
    if (res.changedIds.length === 0) {
      if (res.skippedLockedIds.length > 0) {
        const locked = this.nodes.find((n) => n.id === res.skippedLockedIds[0]);
        if (locked) this.announce(this.getMessages().lockedNode.replace('{label}', locked.label));
      }
      return [];
    }
    this.previewRects = [];
    this.pushHistory();
    this.nodes = res.nodes;
    this.render();
    this.emitChange('edit', res.changedIds);
    this.announce(this.getMessages().matchedSelectionSize.replace('{count}', String(res.changedIds.length)));
    return res.changedIds;
  }

  resizeNode(
    nodeId: string,
    size: { width?: number; height?: number },
    opts: { commit?: boolean; recordHistory?: boolean } = {}
  ): FlowNode | null {
    if (this.destroyed || !this.isEditable()) return null;
    const target = this.nodes.find((n) => n.id === nodeId);
    if (!target) return null;
    if (target.locked) {
      this.announce(this.getMessages().lockedNode.replace('{label}', target.label));
      return null;
    }

    const { node: nextNode, changed } = computeResizedNode(target, size, {
      snapToGrid: this.options.snapToGrid ?? true,
      gridSize: this.options.gridSize ?? 16,
    });

    const commit = opts.commit ?? true;
    if (!commit) {
      this.nodes = this.nodes.map((n) => (n.id === nodeId ? nextNode : n));
      this.render();
      return cloneFlowSnapshot({ nodes: [nextNode], edges: [], groups: [] }).nodes[0]!;
    }

    if (this.pendingHistoryBeforeDrag) {
      this.nodes = this.nodes.map((n) => (n.id === nodeId ? nextNode : n));
      this.pendingHistoryBeforeDrag = false;
      this.history.commitTentative();
      this.revision = ++this.nextRevision;
      this.render();
      this.emitChange('edit', [nodeId]);
      this.announce(this.getMessages().resizedNode.replace('{label}', nextNode.label || nextNode.id));
      return cloneFlowSnapshot({ nodes: [nextNode], edges: [], groups: [] }).nodes[0]!;
    }

    if (!changed) return cloneFlowSnapshot({ nodes: [target], edges: [], groups: [] }).nodes[0]!;

    if (opts.recordHistory !== false) {
      this.pushHistory();
    } else {
      this.bumpRevisionOnly();
    }
    this.nodes = this.nodes.map((n) => (n.id === nodeId ? nextNode : n));
    this.render();
    this.emitChange('edit', [nodeId]);
    this.announce(this.getMessages().resizedNode.replace('{label}', nextNode.label || nextNode.id));
    return cloneFlowSnapshot({ nodes: [nextNode], edges: [], groups: [] }).nodes[0]!;
  }

  setEdgeWaypoints(
    edgeId: string,
    waypoints: readonly FlowPoint[],
    opts: { commit?: boolean; recordHistory?: boolean } = {}
  ): FlowEdge | null {
    if (this.destroyed || !this.isEditable()) return null;
    const existing = this.edges.find((e) => e.id === edgeId);
    if (!existing) return null;

    const clean = waypoints
      .filter((w) => Number.isFinite(w.x) && Number.isFinite(w.y))
      .map((w) => ({
        x: this.snapCoord(w.x),
        y: this.snapCoord(w.y),
      }));

    const nextEdge: FlowEdge = { ...existing };
    if (clean.length > 0) nextEdge.waypoints = clean;
    else delete nextEdge.waypoints;

    const commit = opts.commit ?? true;
    if (!commit) {
      this.edges = this.edges.map((e) => (e.id === edgeId ? nextEdge : e));
      this.render();
      return cloneFlowSnapshot({ nodes: [], edges: [nextEdge], groups: [] }).edges[0]!;
    }

    if (this.pendingHistoryBeforeDrag) {
      this.edges = this.edges.map((e) => (e.id === edgeId ? nextEdge : e));
      this.pendingHistoryBeforeDrag = false;
      this.history.commitTentative();
      this.revision = ++this.nextRevision;
      this.render();
      this.emitChange('edit', [edgeId]);
      this.announce(
        (clean.length === 0 ? this.getMessages().resetWaypoints : this.getMessages().updatedWaypoints).replace(
          '{label}',
          nextEdge.label || nextEdge.id
        )
      );
      return cloneFlowSnapshot({ nodes: [], edges: [nextEdge], groups: [] }).edges[0]!;
    }

    if (opts.recordHistory !== false) {
      this.pushHistory();
    } else {
      this.bumpRevisionOnly();
    }
    this.edges = this.edges.map((e) => (e.id === edgeId ? nextEdge : e));
    this.render();
    this.emitChange('edit', [edgeId]);
    this.announce(
      (clean.length === 0 ? this.getMessages().resetWaypoints : this.getMessages().updatedWaypoints).replace(
        '{label}',
        nextEdge.label || nextEdge.id
      )
    );
    return cloneFlowSnapshot({ nodes: [], edges: [nextEdge], groups: [] }).edges[0]!;
  }

  addEdgeWaypoint(
    edgeId: string,
    point?: FlowPoint,
    insertIndex?: number,
    opts: { recordHistory?: boolean; focus?: boolean } = {}
  ): FlowEdge | null {
    if (this.destroyed || !this.isEditable()) return null;
    const existing = this.edges.find((e) => e.id === edgeId);
    if (!existing) return null;

    let pt = point;
    if (!pt) {
      const routed = routeAllFlowEdges(this.nodes, [existing], {
        direction: this.getDirection(),
      })[0];
      pt = routed?.labelPosition ?? { x: 100, y: 100 };
    }
    const current = [...(existing.waypoints ?? [])];
    const idx =
      insertIndex !== undefined && insertIndex >= 0 && insertIndex <= current.length
        ? insertIndex
        : current.length;
    current.splice(idx, 0, pt);
    this.selectedEdgeIds = new Set([edgeId]);
    this.selectedNodeIds.clear();
    const updated = this.setEdgeWaypoints(edgeId, current, {
      commit: true,
      recordHistory: opts.recordHistory,
    });
    if (updated && opts.focus) {
      this.focusEdgeWaypoint(edgeId, idx);
    }
    return updated;
  }

  moveEdgeWaypoint(
    edgeId: string,
    index: number,
    point: FlowPoint,
    opts: { commit?: boolean; recordHistory?: boolean } = {}
  ): FlowEdge | null {
    if (this.destroyed || !this.isEditable()) return null;
    const existing = this.edges.find((e) => e.id === edgeId);
    if (!existing || !existing.waypoints || index < 0 || index >= existing.waypoints.length) {
      return null;
    }
    const next = existing.waypoints.map((wp, i) => (i === index ? { x: point.x, y: point.y } : wp));
    return this.setEdgeWaypoints(edgeId, next, opts);
  }

  removeEdgeWaypoint(
    edgeId: string,
    index: number,
    opts: { recordHistory?: boolean } = {}
  ): FlowEdge | null {
    if (this.destroyed || !this.isEditable()) return null;
    const existing = this.edges.find((e) => e.id === edgeId);
    if (!existing || !existing.waypoints || index < 0 || index >= existing.waypoints.length) {
      return null;
    }
    const next = existing.waypoints.filter((_, i) => i !== index);
    const updated = this.setEdgeWaypoints(edgeId, next, {
      commit: true,
      recordHistory: opts.recordHistory,
    });
    if (updated) {
      const nextCount = updated.waypoints?.length ?? 0;
      if (nextCount > 0) {
        this.focusEdgeWaypoint(edgeId, Math.min(index, nextCount - 1));
      } else {
        this.focusEdge(edgeId);
      }
    }
    return updated;
  }

  resetEdgeWaypoints(
    edgeId: string,
    opts: { recordHistory?: boolean } = {}
  ): FlowEdge | null {
    if (this.destroyed || !this.isEditable()) return null;
    const existing = this.edges.find((e) => e.id === edgeId);
    if (!existing || !existing.waypoints || existing.waypoints.length === 0) {
      return existing ? cloneFlowSnapshot({ nodes: [], edges: [existing], groups: [] }).edges[0]! : null;
    }
    const updated = this.setEdgeWaypoints(edgeId, [], {
      commit: true,
      recordHistory: opts.recordHistory,
    });
    if (updated) {
      this.focusEdge(edgeId);
    }
    return updated;
  }

  private reportError(err: unknown): Error {
    const error = err instanceof Error ? err : new Error(typeof err === 'string' ? err : 'Flow operation failed.');
    if (!this.destroyed) {
      this.options.onError?.(error);
    }
    return error;
  }

  private buildSvgInternal(): string {
    return buildFlowSvgMarkup(
      {
        nodes: this.nodes,
        edges: this.edges,
        groups: this.groups,
        layoutMode: this.layoutMode,
        sequence: this.sequence,
        gitGraph: this.gitGraph,
        timeline: this.timeline,
        journey: this.journey,
        packet: this.packet,
        quadrant: this.quadrant,
        timing: this.timing,
      },
      {
        direction: this.getDirection(),
        theme: this.getTheme(),
        renderers: this.instanceRenderers,
      }
    );
  }

  exportSvg(): string {
    try {
      const svg = this.buildSvgInternal();
      this.announce(this.getMessages().exportedSvg);
      return svg;
    } catch (err) {
      throw this.reportError(err);
    }
  }

  downloadSvg(filename = 'pallattu-flow.svg'): string {
    const svg = this.exportSvg();
    if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const doc = this.dom.root.ownerDocument;
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = doc.createElement('a');
      link.href = url;
      link.download = filename;
      link.style.display = 'none';
      (doc.body ?? doc.documentElement).appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 0);
    }
    return svg;
  }

  async exportPngDataUrl(width = 1200, height = 800): Promise<string> {
    try {
      const svg = this.buildSvgInternal();
      return await exportFlowPngDataUrl(svg, width, height);
    } catch (err) {
      throw this.reportError(err);
    }
  }

  private buildRenderContext(): FlowRenderContext {
    const rect = this.dom.viewport.getBoundingClientRect();
    const specialRenderer = resolveFlowSpecialRenderer(
      this.getSpecialSlice(),
      this.instanceRenderers
    );
    return {
      nodes: this.nodes,
      edges: this.edges,
      groups: this.groups,
      sequence: this.sequence,
      gitGraph: this.gitGraph,
      timeline: this.timeline,
      journey: this.journey,
      packet: this.packet,
      quadrant: this.quadrant,
      timing: this.timing,
      specialRenderer,
      layoutMode: this.layoutMode,
      direction: this.getDirection(),
      theme: this.getTheme(),
      dir: this.getTextDirection(),
      editable: this.isEditable(),
      showGrid: this.options.showGrid ?? true,
      gridSize: Math.max(4, this.options.gridSize ?? 16),
      showMinimap: this.minimapVisible,
      showTextView: this.textViewVisible,
      showToolbar: this.options.showToolbar ?? true,
      showFullscreen: this.options.showFullscreen ?? true,
      fullscreen: this.fullscreen,
      viewport: this.viewport,
      viewportSize: { width: rect.width || 800, height: rect.height || 500 },
      selectedNodeIds: this.selectedNodeIds,
      selectedEdgeIds: this.selectedEdgeIds,
      canUndo: this.history.canUndo(),
      canRedo: this.history.canRedo(),
      messages: this.getMessages(),
      guides: this.guides,
      draftEdge: this.draftEdge,
      portCandidates: this.portCandidates,
      pendingPortKey: this.pendingPortKey,
      pendingReconnect: this.pendingReconnect,
      marqueeRect: this.marqueeRect,
      previewRects: this.previewRects,
      findPanelOpen: this.findPanelOpen,
      searchQuery: this.searchQuery,
      searchMatches: this.searchMatches,
      highlightedNodeIds: this.highlightedNodeIds,
      highlightedEdgeIds: this.highlightedEdgeIds,
      activeTrace: this.activeTrace,
      hasSavedViewportBeforeSearch: this.savedViewportBeforeSearch !== null,
    };
  }

  private renderViewportOnly(): void {
    if (this.destroyed) return;
    updateFlowViewport(this.dom, this.buildRenderContext());
  }

  private render(): void {
    if (this.destroyed) return;
    const ctx = this.buildRenderContext();
    renderFlowCanvas(this.dom, ctx);
    if (hasSpecialDiagram(ctx) && !ctx.specialRenderer) {
      const kind = detectSpecialDiagramKind(ctx) ?? 'special';
      if (this.lastReportedMissingRendererKind !== kind) {
        this.lastReportedMissingRendererKind = kind;
        this.reportError(new Error(formatMissingFlowRendererMessage(kind)));
      }
    } else {
      this.lastReportedMissingRendererKind = null;
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.selectedNodeIds.clear();
    this.selectedEdgeIds.clear();
    this.guides = [];
    this.draftEdge = null;
    this.marqueeRect = null;
    this.portCandidates.clear();
    this.pendingPortKey = null;
    this.pendingHistoryBeforeDrag = false;
    this.dom.root.ownerDocument.removeEventListener('keydown', this.onDocEscape);
    this.dom.viewport.removeEventListener('pointerdown', this.onViewportPointerDownCapture, true);
    this.dom.nodesLayer.removeEventListener('focusin', this.onNodesFocusIn);
    this.detachInteractions();
    this.resizeObserver?.disconnect();
    this.container.replaceChildren();
  }
}

/** Factory helper mounting a modular PallattuFlowCore instance with explicit or global renderers. */
export function createFlow(
  container: HTMLElement,
  options: PallattuFlowOptions,
  config?: FlowCoreConfig
): PallattuFlowCore {
  return new PallattuFlowCore(container, options, config);
}
