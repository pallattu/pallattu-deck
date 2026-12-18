import { buildFlowSvgMarkup, exportFlowPngDataUrl } from './export-svg.js';
import {
  hasSpecialDiagram,
  resolveFlowSpecialRenderer,
  type FlowCoreConfig,
  type FlowSpecialGraphSlice,
  type FlowSpecialRendererEntry,
} from './flow-registry.js';
import { FlowHistoryStack } from './history.js';
import { attachFlowInteractions } from './interactions.js';
import { DEFAULT_NODE_HEIGHT, DEFAULT_NODE_WIDTH, autoLayoutFlowGraph, computeGraphBounds } from './layout.js';
import { sanitizeFlowColor } from './shapes.js';
import {
  createFlowDom,
  renderFlowCanvas,
  updateFlowViewport,
  type DraftEdgePreview,
  type FlowDomHandles,
  type FlowRenderContext,
} from './render-canvas.js';
import type {
  FlowAutoLayoutOptions,
  FlowEdge,
  FlowGitGraph,
  FlowGroup,
  FlowJourneyDiagram,
  FlowLayoutDirection,
  FlowLayoutMode,
  FlowNode,
  FlowPacketDiagram,
  FlowPoint,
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
  type FlowSnapshot,
  type FlowTextDirection,
  type FlowTheme,
  type FlowViewport,
  type PallattuFlowOptions,
  type PallattuFlowState,
} from './ui-types.js';
import { canConnectPorts } from './validate.js';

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
  private minimapVisible: boolean;
  private fullscreen = false;
  private viewport: FlowViewport;
  private selectedNodeIds = new Set<string>();
  private selectedEdgeIds = new Set<string>();
  private history = new FlowHistoryStack(100);
  private guides: FlowAlignmentGuide[] = [];
  private draftEdge: DraftEdgePreview | null = null;
  private portCandidates = new Map<string, 'valid' | 'invalid'>();
  private pendingPortKey: string | null = null;
  private marqueeRect: FlowRect | null = null;
  private pendingHistoryBeforeDrag = false;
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

  constructor(container: HTMLElement, options: PallattuFlowOptions, config?: FlowCoreConfig) {
    if (typeof document === 'undefined') {
      throw new Error('PallattuFlowCore requires a browser DOM environment.');
    }
    this.container = container;
    this.options = { ...options };
    this.instanceRenderers = config?.renderers;
    this.minimapVisible = options.showMinimap ?? true;
    this.diagramKind = options.diagramKind;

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
        if (preview.marqueeRect !== undefined) this.marqueeRect = preview.marqueeRect;
        this.render();
      },
      setViewport: (vp) => this.setViewport(vp),
      setSelection: (nodeIds, edgeIds) => this.applySelection(nodeIds, edgeIds),
      beginDragHistory: () => {
        if (this.destroyed) return;
        this.history.pushTentative(this.captureSnapshot());
        this.pendingHistoryBeforeDrag = true;
      },
      cancelPendingHistory: () => {
        if (this.destroyed) return;
        if (this.pendingHistoryBeforeDrag) {
          this.history.discardLast();
          this.pendingHistoryBeforeDrag = false;
          this.render();
        }
      },
      moveNodes: (updates, commit, action) => this.applyNodeMoves(updates, commit, action),
      connectPorts: (sn, sp, tn, tp) => this.createEdge(sn, sp, tn, tp),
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
      toggleFullscreen: () => {
        this.toggleFullscreen();
      },
      isFullscreen: () => this.fullscreen,
    });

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

  private emitChange(action: FlowChangeAction, affectedIds: string[]): void {
    const snap = cloneFlowSnapshot(this.captureSnapshot());
    this.options.onChange?.({
      nodes: snap.nodes,
      edges: snap.edges,
      groups: snap.groups,
      action,
      affectedIds,
    });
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
    action: 'move' | 'keyboard'
  ): void {
    if (this.destroyed || updates.size === 0) return;
    this.nodes = this.nodes.map((n) => {
      const pt = updates.get(n.id);
      return pt ? { ...n, x: pt.x, y: pt.y } : n;
    });
    this.render();
    if (commit) {
      this.pendingHistoryBeforeDrag = false;
      this.history.commitTentative();
      this.emitChange(action, [...updates.keys()]);
      this.announce(this.getMessages().movedNodes.replace('{count}', String(updates.size)));
    }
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

    this.history.push(this.captureSnapshot());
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
    for (const n of this.nodes) {
      if (this.selectedNodeIds.has(n.id)) {
        if (n.locked) {
          this.announce(this.getMessages().lockedNode.replace('{label}', n.label));
          return;
        }
        unlockedRemovedNodes.add(n.id);
      }
    }

    const removedEdgeIds = new Set(
      this.edges.filter((e) => this.selectedEdgeIds.has(e.id)).map((e) => e.id)
    );
    if (unlockedRemovedNodes.size === 0 && removedEdgeIds.size === 0) {
      this.selectedNodeIds.clear();
      this.selectedEdgeIds.clear();
      return;
    }

    const affected = [...unlockedRemovedNodes, ...removedEdgeIds];
    this.history.push(this.captureSnapshot());
    this.nodes = this.nodes.filter((n) => !unlockedRemovedNodes.has(n.id));
    this.edges = this.edges.filter(
      (e) =>
        !this.selectedEdgeIds.has(e.id) &&
        !unlockedRemovedNodes.has(e.sourceNodeId) &&
        !unlockedRemovedNodes.has(e.targetNodeId)
    );
    this.selectedNodeIds.clear();
    this.selectedEdgeIds.clear();
    this.render();
    this.options.onSelect?.({ nodeIds: [], edgeIds: [] });
    this.emitChange('delete', affected);
    this.announce(this.getMessages().deletedSelection);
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
      this.history.push(this.captureSnapshot());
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
      this.history.push(this.captureSnapshot());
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

  updateEdge(
    edgeId: string,
    patch: Partial<Omit<FlowEdge, 'id' | 'sourceNodeId' | 'targetNodeId'>>,
    opts: { recordHistory?: boolean } = {}
  ): FlowEdge | null {
    if (this.destroyed) return null;
    const existing = this.edges.find((e) => e.id === edgeId);
    if (!existing) return null;

    if (opts.recordHistory !== false) {
      this.history.push(this.captureSnapshot());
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

    this.edges = this.edges.map((e) => (e.id === edgeId ? updated : e));
    this.render();
    this.emitChange('edit', [edgeId]);
    this.announce(
      this.getMessages().updatedEdge.replace('{label}', updated.label || updated.id)
    );
    return cloneFlowSnapshot({ nodes: [], edges: [updated], groups: [] }).edges[0]!;
  }

  applyGraphSnapshot(
    snapshot: Partial<FlowSnapshot> & { direction?: FlowLayoutDirection },
    opts: { recordHistory?: boolean; action?: FlowChangeAction; preserveSelection?: boolean } = {}
  ): void {
    if (this.destroyed) return;
    if (opts.recordHistory !== false) {
      this.history.push(this.captureSnapshot());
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
    const prevZoom = this.viewport.zoom;

    this.options = { ...this.options, ...nextOptions };

    let selectionChanged = false;
    if (
      (nextOptions.nodes && nextOptions.nodes !== prevNodes) ||
      (nextOptions.edges && nextOptions.edges !== prevEdges) ||
      (nextOptions.groups && nextOptions.groups !== prevGroups) ||
      'sequence' in nextOptions ||
      'gitGraph' in nextOptions ||
      'timeline' in nextOptions ||
      'journey' in nextOptions ||
      'packet' in nextOptions ||
      'quadrant' in nextOptions ||
      'timing' in nextOptions ||
      'layoutMode' in nextOptions ||
      'diagramKind' in nextOptions
    ) {
      const snap = cloneFlowSnapshot({
        nodes: nextOptions.nodes ?? this.nodes,
        edges: nextOptions.edges ?? this.edges,
        groups: nextOptions.groups ?? this.groups,
        sequence: 'sequence' in nextOptions ? nextOptions.sequence : this.sequence,
        gitGraph: 'gitGraph' in nextOptions ? nextOptions.gitGraph : this.gitGraph,
        timeline: 'timeline' in nextOptions ? nextOptions.timeline : this.timeline,
        journey: 'journey' in nextOptions ? nextOptions.journey : this.journey,
        packet: 'packet' in nextOptions ? nextOptions.packet : this.packet,
        quadrant: 'quadrant' in nextOptions ? nextOptions.quadrant : this.quadrant,
        timing: 'timing' in nextOptions ? nextOptions.timing : this.timing,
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
    this.history.push(this.captureSnapshot());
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

  exportSvg(): string {
    const svg = buildFlowSvgMarkup(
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
    this.announce(this.getMessages().exportedSvg);
    return svg;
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

  exportPngDataUrl(width = 1200, height = 800): Promise<string> {
    const svg = this.exportSvg();
    return exportFlowPngDataUrl(svg, width, height);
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
      marqueeRect: this.marqueeRect,
    };
  }

  private renderViewportOnly(): void {
    if (this.destroyed) return;
    updateFlowViewport(this.dom, this.buildRenderContext());
  }

  private render(): void {
    if (this.destroyed) return;
    renderFlowCanvas(this.dom, this.buildRenderContext());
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
