import { DEFAULT_NODE_HEIGHT, DEFAULT_NODE_WIDTH } from './layout.js';
import { computeAlignmentGuides, portCandidateKey, type DraftEdgePreview, type FlowDomHandles } from './render-canvas.js';
import { resolvePortAnchor } from './routing.js';
import { resolveNodeSize } from './shapes.js';
import type { FlowEdge, FlowLayoutDirection, FlowNode, FlowPoint, FlowPortSide, FlowRect } from './types.js';
import type { FlowAlignmentGuide, FlowMessages, FlowViewport } from './ui-types.js';
import { canConnectPorts } from './validate.js';

export interface FlowInteractionCallbacks {
  getMessages: () => FlowMessages;
  getState: () => {
    nodes: FlowNode[];
    edges: FlowEdge[];
    direction: FlowLayoutDirection;
    editable: boolean;
    snapToGrid: boolean;
    gridSize: number;
    minZoom: number;
    maxZoom: number;
    viewport: FlowViewport;
    selectedNodeIds: Set<string>;
    selectedEdgeIds: Set<string>;
  };
  setPreview: (preview: {
    guides?: FlowAlignmentGuide[];
    draftEdge?: DraftEdgePreview | null;
    portCandidates?: Map<string, 'valid' | 'invalid'>;
    pendingPortKey?: string | null;
    pendingReconnect?: { edgeId: string; endpoint: 'source' | 'target' } | null;
    marqueeRect?: FlowRect | null;
  }) => void;
  setViewport: (viewport: FlowViewport) => void;
  setSelection: (nodeIds: string[], edgeIds: string[]) => void;
  beginDragHistory: () => void;
  moveNodes: (
    updates: ReadonlyMap<string, FlowPoint>,
    commit: boolean,
    action: 'move' | 'keyboard',
    guides?: FlowAlignmentGuide[]
  ) => void;
  cancelPendingHistory: () => void;
  connectPorts: (sourceNodeId: string, sourcePortId: string | undefined, targetNodeId: string, targetPortId: string | undefined) => void;
  reconnectEdge?: (
    edgeId: string,
    endpoints: { sourceNodeId?: string; sourcePortId?: string; targetNodeId?: string; targetPortId?: string }
  ) => { ok: boolean; reason?: string };
  rejectPortConnection: (reason: string) => void;
  announceStatus?: (message: string) => void;
  announceLockedNode: (label: string) => void;
  deleteSelection: () => void;
  undo: () => void;
  redo: () => void;
  zoomBy: (factor: number, focalClientPoint?: FlowPoint) => void;
  fitView: () => void;
  autoLayout: () => void;
  exportSvg: () => void;
  toggleMinimap: () => void;
  toggleTextView: () => void;
  toggleFindPanel?: () => void;
  setFindPanelVisible?: (visible: boolean) => void;
  searchNodes?: (query: string) => void;
  focusSearchResult?: (nodeId: string) => void;
  traceDependencies?: (nodeId: string, direction: 'incoming' | 'outgoing' | 'both') => void;
  clearHighlight?: () => void;
  restoreViewportBeforeSearch?: () => void;
  copySelection?: () => void;
  pasteClipboard?: () => void;
  duplicateSelection?: () => void;
  toggleGroupCollapsed?: (groupId: string) => void;
  moveSelectionBetweenGroups?: (delta: -1 | 1) => void;
  resizeNode?: (nodeId: string, size: { width: number; height: number }, commit: boolean) => void;
  addEdgeWaypoint?: (edgeId: string, point?: FlowPoint, insertIndex?: number) => unknown;
  moveEdgeWaypoint?: (edgeId: string, index: number, point: FlowPoint, commit: boolean) => unknown;
  removeEdgeWaypoint?: (edgeId: string, index: number) => void;
  setEdgeWaypoints?: (edgeId: string, waypoints: readonly FlowPoint[], commit: boolean) => void;
  resetEdgeWaypoints?: (edgeId: string) => void;
  focusEdge?: (edgeId: string) => boolean;
  focusEdgeWaypoint?: (edgeId: string, index: number) => boolean;
  toggleFullscreen: () => void;
  panBy: (dx: number, dy: number) => void;
  nudgeSelection: (dx: number, dy: number) => void;
  selectAndFocusNode: (nodeId: string) => void;
  selectAndFocusEdge: (edgeId: string) => void;
  isFullscreen: () => boolean;
}

type DragSession =
  | {
      kind: 'pan';
      pointerId: number;
      startClient: FlowPoint;
      startViewport: FlowViewport;
    }
  | {
      kind: 'marquee';
      pointerId: number;
      startScreen: FlowPoint;
      currentScreen: FlowPoint;
    }
  | {
      kind: 'node';
      pointerId: number;
      startClient: FlowPoint;
      initialPositions: Map<string, FlowPoint>;
      moved: boolean;
      narrowToNodeId?: string;
    }
  | {
      kind: 'connect';
      pointerId: number;
      sourceNodeId: string;
      sourcePortId: string | undefined;
      startClient: FlowPoint;
      moved: boolean;
      startWorld: FlowPoint;
      currentWorld: FlowPoint;
      hoveredTarget: { nodeId: string; portId: string | undefined; valid: boolean; reason?: string } | null;
      candidates: Map<string, 'valid' | 'invalid'>;
    }
  | {
      kind: 'reconnect';
      pointerId: number;
      edgeId: string;
      endpoint: 'source' | 'target';
      fixedAnchor: FlowPoint;
      startClient: FlowPoint;
      moved: boolean;
      currentWorld: FlowPoint;
      hoveredTarget: { nodeId: string; portId: string | undefined; valid: boolean; reason?: string } | null;
      candidates: Map<string, 'valid' | 'invalid'>;
    }
  | {
      kind: 'resize';
      pointerId: number;
      nodeId: string;
      startClient: FlowPoint;
      initialSize: { width: number; height: number };
      currentSize: { width: number; height: number };
      moved: boolean;
    }
  | {
      kind: 'waypoint';
      pointerId: number;
      edgeId: string;
      index: number;
      startClient: FlowPoint;
      initialWaypoints: FlowPoint[];
      initialPoint: FlowPoint;
      currentPoint: FlowPoint;
      moved: boolean;
    }
  | {
      kind: 'minimap';
      pointerId: number;
    };

function defaultSide(direction: FlowLayoutDirection, dir: 'in' | 'out'): FlowPortSide {
  if (direction === 'RL') return dir === 'out' ? 'left' : 'right';
  if (direction === 'TB') return dir === 'out' ? 'bottom' : 'top';
  if (direction === 'BT') return dir === 'out' ? 'top' : 'bottom';
  return dir === 'out' ? 'right' : 'left';
}

export function attachFlowInteractions(
  dom: FlowDomHandles,
  cb: FlowInteractionCallbacks
): () => void {
  let drag: DragSession | null = null;
  let pendingConnect: {
    sourceNodeId: string;
    sourcePortId: string | undefined;
  } | null = null;
  let pendingReconnect: {
    edgeId: string;
    endpoint: 'source' | 'target';
  } | null = null;
  const win = dom.root.ownerDocument.defaultView;

  const computeReconnectCandidates = (
    s: ReturnType<FlowInteractionCallbacks['getState']>,
    edgeId: string,
    endpoint: 'source' | 'target'
  ): Map<string, 'valid' | 'invalid'> => {
    const edge = s.edges.find((e) => e.id === edgeId);
    const candidates = new Map<string, 'valid' | 'invalid'>();
    if (!edge) return candidates;
    for (const n of s.nodes) {
      for (const p of n.ports ?? []) {
        const res =
          endpoint === 'source'
            ? canConnectPorts(s.nodes, s.edges, n.id, p.id, edge.targetNodeId, edge.targetPortId, edgeId)
            : canConnectPorts(s.nodes, s.edges, edge.sourceNodeId, edge.sourcePortId, n.id, p.id, edgeId);
        candidates.set(portCandidateKey(n.id, p.id), res.compatible ? 'valid' : 'invalid');
      }
    }
    return candidates;
  };

  const computePortCandidates = (
    s: ReturnType<FlowInteractionCallbacks['getState']>,
    sourceNodeId: string,
    sourcePortId: string | undefined
  ): Map<string, 'valid' | 'invalid'> => {
    const sourceNode = s.nodes.find((n) => n.id === sourceNodeId);
    const sourcePort = sourceNode?.ports?.find((p) => p.id === sourcePortId);
    const candidates = new Map<string, 'valid' | 'invalid'>();
    for (const n of s.nodes) {
      for (const p of n.ports ?? []) {
        if (n.id === sourceNodeId && p.id === sourcePortId) continue;
        const res =
          sourcePort?.direction === 'in'
            ? canConnectPorts(s.nodes, s.edges, n.id, p.id, sourceNodeId, sourcePortId)
            : canConnectPorts(s.nodes, s.edges, sourceNodeId, sourcePortId, n.id, p.id);
        candidates.set(portCandidateKey(n.id, p.id), res.compatible ? 'valid' : 'invalid');
      }
    }
    return candidates;
  };

  const commitPortConnection = (
    s: ReturnType<FlowInteractionCallbacks['getState']>,
    sourceNodeId: string,
    sourcePortId: string | undefined,
    targetNodeId: string,
    targetPortId: string | undefined
  ): void => {
    const srcNode = s.nodes.find((n) => n.id === sourceNodeId);
    const srcPort = srcNode?.ports?.find((p) => p.id === sourcePortId);
    const res =
      srcPort?.direction === 'in'
        ? canConnectPorts(s.nodes, s.edges, targetNodeId, targetPortId, sourceNodeId, sourcePortId)
        : canConnectPorts(s.nodes, s.edges, sourceNodeId, sourcePortId, targetNodeId, targetPortId);
    if (!res.compatible) {
      cb.rejectPortConnection(res.reason ?? 'Ports are incompatible.');
      return;
    }
    if (srcPort?.direction === 'in') {
      cb.connectPorts(targetNodeId, targetPortId, sourceNodeId, sourcePortId);
    } else {
      cb.connectPorts(sourceNodeId, sourcePortId, targetNodeId, targetPortId);
    }
  };

  const clearPendingConnect = (announceCancelled = false): void => {
    const hadReconnect = pendingReconnect !== null;
    if (pendingReconnect) {
      pendingReconnect = null;
      cb.setPreview({ draftEdge: null, portCandidates: new Map(), pendingPortKey: null, pendingReconnect: null });
      if (announceCancelled) {
        cb.announceStatus?.(cb.getMessages().reconnectCancelled);
      }
      return;
    }
    if (!pendingConnect) return;
    pendingConnect = null;
    cb.setPreview({ draftEdge: null, portCandidates: new Map(), pendingPortKey: null, pendingReconnect: null });
    if (announceCancelled && !hadReconnect) {
      cb.announceStatus?.(cb.getMessages().connectionCancelled);
    }
  };

  const commitReconnectToNodePort = (
    edgeId: string,
    endpoint: 'source' | 'target',
    nodeId: string,
    portId: string | undefined
  ): void => {
    const endpoints =
      endpoint === 'source'
        ? { sourceNodeId: nodeId, sourcePortId: portId }
        : { targetNodeId: nodeId, targetPortId: portId };
    const res = cb.reconnectEdge?.(edgeId, endpoints);
    if (res && !res.ok && res.reason) {
      cb.rejectPortConnection(res.reason);
    }
  };

  const activatePortForConnect = (
    s: ReturnType<FlowInteractionCallbacks['getState']>,
    nodeId: string,
    portId: string | undefined
  ): void => {
    if (!s.editable) return;
    if (pendingReconnect) {
      const recon = pendingReconnect;
      pendingReconnect = null;
      cb.setPreview({ draftEdge: null, portCandidates: new Map(), pendingPortKey: null, pendingReconnect: null });
      commitReconnectToNodePort(recon.edgeId, recon.endpoint, nodeId, portId);
      return;
    }
    if (!pendingConnect) {
      const candidates = computePortCandidates(s, nodeId, portId);
      pendingConnect = { sourceNodeId: nodeId, sourcePortId: portId };
      cb.setPreview({
        draftEdge: null,
        portCandidates: candidates,
        pendingPortKey: portCandidateKey(nodeId, portId),
      });
      cb.announceStatus?.(cb.getMessages().connectionStarted);
      return;
    }
    if (pendingConnect.sourceNodeId === nodeId && pendingConnect.sourcePortId === portId) {
      clearPendingConnect(true);
      return;
    }
    const src = pendingConnect;
    pendingConnect = null;
    cb.setPreview({ draftEdge: null, portCandidates: new Map(), pendingPortKey: null });
    commitPortConnection(s, src.sourceNodeId, src.sourcePortId, nodeId, portId);
  };

  const clientToViewport = (clientX: number, clientY: number): FlowPoint => {
    const rect = dom.viewport.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const clientToWorld = (clientX: number, clientY: number, vp: FlowViewport): FlowPoint => {
    const local = clientToViewport(clientX, clientY);
    return {
      x: (local.x - vp.x) / vp.zoom,
      y: (local.y - vp.y) / vp.zoom,
    };
  };

  const snapValue = (v: number, snapToGrid: boolean, gridSize: number): number => {
    if (!snapToGrid || gridSize <= 1) return Math.round(v);
    return Math.round(v / gridSize) * gridSize;
  };

  const panMinimapToClient = (clientX: number, clientY: number): void => {
    const rect = dom.minimap.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const minX = Number(dom.minimap.dataset.minX ?? '0');
    const minY = Number(dom.minimap.dataset.minY ?? '0');
    const worldW = Number(dom.minimap.dataset.worldW ?? '800');
    const worldH = Number(dom.minimap.dataset.worldH ?? '600');
    const rx = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const ry = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    const worldX = minX + rx * worldW;
    const worldY = minY + ry * worldH;
    const vpRect = dom.viewport.getBoundingClientRect();
    const s = cb.getState();
    cb.setViewport({
      zoom: s.viewport.zoom,
      x: vpRect.width / 2 - worldX * s.viewport.zoom,
      y: vpRect.height / 2 - worldY * s.viewport.zoom,
    });
  };

  const onToolbarClick = (e: MouseEvent): void => {
    const target = e.target as HTMLElement | null;
    const btn = target?.closest<HTMLButtonElement>('button[data-action]');
    if (!btn || btn.disabled) return;
    const action = btn.dataset.action;
    if (action === 'zoom-in') cb.zoomBy(1.15);
    else if (action === 'zoom-out') cb.zoomBy(1 / 1.15);
    else if (action === 'fit-view') cb.fitView();
    else if (action === 'auto-layout') cb.autoLayout();
    else if (action === 'undo') cb.undo();
    else if (action === 'redo') cb.redo();
    else if (action === 'export-svg') cb.exportSvg();
    else if (action === 'toggle-text-view') cb.toggleTextView();
    else if (action === 'toggle-find') {
      cb.toggleFindPanel?.();
      const input = dom.findPanel.querySelector<HTMLInputElement>('[data-pf-find-input]');
      if (!dom.findPanel.hidden && input) {
        input.focus({ preventScroll: true });
      }
    }
    else if (action === 'toggle-minimap') cb.toggleMinimap();
    else if (action === 'toggle-fullscreen') cb.toggleFullscreen();
  };

  const onMoveBarClick = (e: MouseEvent): void => {
    const target = e.target as HTMLElement | null;
    const btn = target?.closest<HTMLButtonElement>('button[data-move-dir]');
    if (!btn || btn.disabled) return;
    const s = cb.getState();
    const step = e.shiftKey ? Math.max(20, s.gridSize * 2) : Math.max(8, s.gridSize);
    const dir = btn.dataset.moveDir;
    const dx = dir === 'left' ? -step : dir === 'right' ? step : 0;
    const dy = dir === 'up' ? -step : dir === 'down' ? step : 0;
    if (dx !== 0 || dy !== 0) {
      cb.nudgeSelection(dx, dy);
    }
  };

  const onTextViewClick = (e: MouseEvent): void => {
    const target = e.target as HTMLElement | null;
    const nodeBtn = target?.closest<HTMLButtonElement>('button[data-pf-outline-node]');
    if (nodeBtn?.dataset.pfOutlineNode) {
      cb.selectAndFocusNode(nodeBtn.dataset.pfOutlineNode);
      return;
    }
    const edgeBtn = target?.closest<HTMLButtonElement>('button[data-pf-outline-edge]');
    if (edgeBtn?.dataset.pfOutlineEdge) {
      cb.selectAndFocusEdge(edgeBtn.dataset.pfOutlineEdge);
    }
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (drag) return;
    if (e.button !== 0 && e.button !== 1) return;
    const target = e.target as HTMLElement | null;
    if (!target) return;

    if (dom.minimap.contains(target)) {
      e.preventDefault();
      drag = { kind: 'minimap', pointerId: e.pointerId };
      panMinimapToClient(e.clientX, e.clientY);
      return;
    }
    if (dom.moveBar.contains(target) || dom.findPanel.contains(target)) {
      return;
    }
    const collapseBtn = target.closest<HTMLButtonElement>('.pf-group-collapse-btn');
    if (collapseBtn && e.button === 0) {
      e.preventDefault();
      e.stopPropagation();
      const gid = collapseBtn.dataset.groupCollapse;
      if (gid) cb.toggleGroupCollapsed?.(gid);
      return;
    }

    const s = cb.getState();

    const resizeHandle = target.closest<HTMLElement>('.pf-resize-handle');
    if (resizeHandle && e.button === 0 && s.editable) {
      e.preventDefault();
      e.stopPropagation();
      const nodeId = resizeHandle.dataset.nodeId;
      const node = s.nodes.find((n) => n.id === nodeId);
      if (!node || node.locked) return;
      const initSize = resolveNodeSize(node, DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT);
      drag = {
        kind: 'resize',
        pointerId: e.pointerId,
        nodeId: node.id,
        startClient: { x: e.clientX, y: e.clientY },
        initialSize: initSize,
        currentSize: initSize,
        moved: false,
      };
      return;
    }

    const waypointAdd = target.closest<SVGElement>('.pf-edge-waypoint-add');
    if (waypointAdd && e.button === 0 && s.editable) {
      e.preventDefault();
      e.stopPropagation();
      const edgeId = waypointAdd.getAttribute('data-edge-id');
      if (edgeId) {
        cb.addEdgeWaypoint?.(edgeId);
      }
      return;
    }

    const waypointHandle = target.closest<SVGElement>('.pf-edge-waypoint');
    if (waypointHandle && e.button === 0 && s.editable) {
      e.preventDefault();
      e.stopPropagation();
      const edgeId = waypointHandle.getAttribute('data-edge-id');
      const idx = Number(waypointHandle.getAttribute('data-waypoint-index') ?? '-1');
      const edge = edgeId ? s.edges.find((ed) => ed.id === edgeId) : undefined;
      const wps = edge?.waypoints ?? [];
      if (!edgeId || idx < 0 || idx >= wps.length) return;
      const wp = wps[idx]!;
      (waypointHandle as unknown as HTMLElement).focus?.({ preventScroll: true });
      drag = {
        kind: 'waypoint',
        pointerId: e.pointerId,
        edgeId,
        index: idx,
        startClient: { x: e.clientX, y: e.clientY },
        initialWaypoints: wps.map((p) => ({ x: p.x, y: p.y })),
        initialPoint: { x: wp.x, y: wp.y },
        currentPoint: { x: wp.x, y: wp.y },
        moved: false,
      };
      return;
    }

    const edgeHandle = target.closest<SVGElement>('.pf-edge-handle');
    if (edgeHandle && e.button === 0 && s.editable) {
      e.preventDefault();
      e.stopPropagation();
      const edgeId = edgeHandle.getAttribute('data-edge-id');
      const endpoint = edgeHandle.getAttribute('data-endpoint') as 'source' | 'target' | null;
      if (!edgeId || (endpoint !== 'source' && endpoint !== 'target')) return;
      const edge = s.edges.find((ed) => ed.id === edgeId);
      if (!edge) return;
      const fixedNodeId = endpoint === 'source' ? edge.targetNodeId : edge.sourceNodeId;
      const fixedPortId = endpoint === 'source' ? edge.targetPortId : edge.sourcePortId;
      const fixedNode = s.nodes.find((n) => n.id === fixedNodeId);
      if (!fixedNode) return;
      const fixedPort = fixedNode.ports?.find((p) => p.id === fixedPortId);
      const fixedAnchor = resolvePortAnchor(
        fixedNode,
        fixedPortId,
        defaultSide(s.direction, fixedPort?.direction ?? (endpoint === 'source' ? 'in' : 'out')),
        DEFAULT_NODE_WIDTH,
        DEFAULT_NODE_HEIGHT,
        s.direction
      );
      const candidates = computeReconnectCandidates(s, edgeId, endpoint);
      const currentWorld = clientToWorld(e.clientX, e.clientY, s.viewport);
      drag = {
        kind: 'reconnect',
        pointerId: e.pointerId,
        edgeId,
        endpoint,
        fixedAnchor: { x: fixedAnchor.x, y: fixedAnchor.y },
        startClient: { x: e.clientX, y: e.clientY },
        moved: false,
        currentWorld,
        hoveredTarget: null,
        candidates,
      };
      cb.setPreview({
        portCandidates: candidates,
        pendingReconnect: { edgeId, endpoint },
        draftEdge: null,
      });
      return;
    }

    const portBtn = target.closest<HTMLElement>('.pf-port');
    if (portBtn && e.button === 0 && s.editable) {
      e.preventDefault();
      e.stopPropagation();
      const sourceNodeId = portBtn.dataset.nodeId;
      const sourcePortId = portBtn.dataset.portId;
      if (!sourceNodeId) return;
      const sourceNode = s.nodes.find((n) => n.id === sourceNodeId);
      if (!sourceNode) return;
      const sourcePort = sourceNode.ports?.find((p) => p.id === sourcePortId);
      const anchor = resolvePortAnchor(
        sourceNode,
        sourcePortId,
        defaultSide(s.direction, sourcePort?.direction ?? 'out'),
        DEFAULT_NODE_WIDTH,
        DEFAULT_NODE_HEIGHT,
        s.direction
      );

      const candidates = computePortCandidates(s, sourceNodeId, sourcePortId);

      const startWorld = { x: anchor.x, y: anchor.y };
      const currentWorld = clientToWorld(e.clientX, e.clientY, s.viewport);
      drag = {
        kind: 'connect',
        pointerId: e.pointerId,
        sourceNodeId,
        sourcePortId,
        startClient: { x: e.clientX, y: e.clientY },
        moved: false,
        startWorld,
        currentWorld,
        hoveredTarget: null,
        candidates,
      };
      cb.setPreview({
        portCandidates: candidates,
        pendingPortKey: pendingConnect
          ? portCandidateKey(pendingConnect.sourceNodeId, pendingConnect.sourcePortId)
          : portCandidateKey(sourceNodeId, sourcePortId),
        draftEdge: null,
      });
      return;
    }

    clearPendingConnect();

    const nodeCard = target.closest<HTMLElement>('.pf-node');
    if (nodeCard && e.button === 0) {
      e.preventDefault();
      const nodeId = nodeCard.dataset.nodeId;
      if (!nodeId) return;
      const node = s.nodes.find((n) => n.id === nodeId);
      if (!node) return;

      nodeCard.focus({ preventScroll: true });

      const nextSelected = new Set(s.selectedNodeIds);
      let narrowToNodeId: string | undefined;
      if (e.shiftKey || e.metaKey || e.ctrlKey) {
        if (nextSelected.has(nodeId)) nextSelected.delete(nodeId);
        else nextSelected.add(nodeId);
      } else if (!nextSelected.has(nodeId)) {
        nextSelected.clear();
        nextSelected.add(nodeId);
      } else if (nextSelected.size > 1) {
        if (!s.editable || node.locked) {
          nextSelected.clear();
          nextSelected.add(nodeId);
        } else {
          narrowToNodeId = nodeId;
        }
      }
      cb.setSelection([...nextSelected], []);

      if (!s.editable || node.locked) {
        if (node.locked && s.editable) cb.announceLockedNode(node.label);
        return;
      }

      const initialPositions = new Map<string, FlowPoint>();
      for (const id of nextSelected) {
        const candidate = s.nodes.find((n) => n.id === id);
        if (candidate && !candidate.locked) {
          initialPositions.set(id, { x: candidate.x, y: candidate.y });
        }
      }
      if (initialPositions.size === 0) return;

      drag = {
        kind: 'node',
        pointerId: e.pointerId,
        startClient: { x: e.clientX, y: e.clientY },
        initialPositions,
        moved: false,
        ...(narrowToNodeId ? { narrowToNodeId } : {}),
      };
      return;
    }

    const edgeHit = target.closest<SVGElement>('[data-edge-id]');
    if (edgeHit && e.button === 0) {
      e.preventDefault();
      const edgeId = edgeHit.dataset.edgeId;
      if (edgeId) {
        cb.setSelection([], [edgeId]);
        dom.viewport.focus({ preventScroll: true });
      }
      return;
    }

    dom.viewport.focus({ preventScroll: true });

    if (e.shiftKey && e.button === 0) {
      e.preventDefault();
      const p = clientToViewport(e.clientX, e.clientY);
      drag = { kind: 'marquee', pointerId: e.pointerId, startScreen: p, currentScreen: p };
      cb.setPreview({ marqueeRect: { x: p.x, y: p.y, width: 0, height: 0 } });
      return;
    }

    if (e.button === 0 && !e.shiftKey) {
      cb.setSelection([], []);
    }
    e.preventDefault();
    drag = {
      kind: 'pan',
      pointerId: e.pointerId,
      startClient: { x: e.clientX, y: e.clientY },
      startViewport: { ...s.viewport },
    };
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const s = cb.getState();

    if (drag.kind === 'minimap') {
      panMinimapToClient(e.clientX, e.clientY);
      return;
    }

    if (drag.kind === 'pan') {
      cb.setViewport({
        zoom: drag.startViewport.zoom,
        x: drag.startViewport.x + (e.clientX - drag.startClient.x),
        y: drag.startViewport.y + (e.clientY - drag.startClient.y),
      });
      return;
    }

    if (drag.kind === 'marquee') {
      drag.currentScreen = clientToViewport(e.clientX, e.clientY);
      const x = Math.min(drag.startScreen.x, drag.currentScreen.x);
      const y = Math.min(drag.startScreen.y, drag.currentScreen.y);
      const width = Math.abs(drag.currentScreen.x - drag.startScreen.x);
      const height = Math.abs(drag.currentScreen.y - drag.startScreen.y);
      cb.setPreview({ marqueeRect: { x, y, width, height } });
      return;
    }

    if (drag.kind === 'node') {
      const dxWorld = (e.clientX - drag.startClient.x) / s.viewport.zoom;
      const dyWorld = (e.clientY - drag.startClient.y) / s.viewport.zoom;
      if (!drag.moved) {
        if (Math.abs(dxWorld) <= 0.5 && Math.abs(dyWorld) <= 0.5) {
          return;
        }
        drag.moved = true;
        cb.beginDragHistory();
      }

      const draftPositions = new Map<string, FlowPoint>();
      const movedIds = new Set<string>();
      const previewNodes: FlowNode[] = [];
      for (const n of s.nodes) {
        const init = drag.initialPositions.get(n.id);
        if (init) {
          movedIds.add(n.id);
          const snappedX = snapValue(init.x + dxWorld, s.snapToGrid, s.gridSize);
          const snappedY = snapValue(init.y + dyWorld, s.snapToGrid, s.gridSize);
          draftPositions.set(n.id, { x: snappedX, y: snappedY });
          previewNodes.push({ ...n, x: snappedX, y: snappedY });
        } else {
          previewNodes.push(n);
        }
      }

      const align = computeAlignmentGuides(movedIds, previewNodes, 6);
      if (align.dx !== 0 || align.dy !== 0) {
        for (const [id, pt] of draftPositions.entries()) {
          draftPositions.set(id, { x: Math.round(pt.x + align.dx), y: Math.round(pt.y + align.dy) });
        }
      }
      cb.moveNodes(draftPositions, false, 'move', align.guides);
      return;
    }

    if (drag.kind === 'resize') {
      const dxWorld = (e.clientX - drag.startClient.x) / s.viewport.zoom;
      const dyWorld = (e.clientY - drag.startClient.y) / s.viewport.zoom;
      if (!drag.moved) {
        if (Math.abs(dxWorld) <= 0.5 && Math.abs(dyWorld) <= 0.5) return;
        drag.moved = true;
        cb.beginDragHistory();
      }
      const nextW = Math.max(64, snapValue(drag.initialSize.width + dxWorld, s.snapToGrid, s.gridSize));
      const nextH = Math.max(40, snapValue(drag.initialSize.height + dyWorld, s.snapToGrid, s.gridSize));
      drag.currentSize = { width: nextW, height: nextH };
      cb.resizeNode?.(drag.nodeId, drag.currentSize, false);
      return;
    }

    if (drag.kind === 'waypoint') {
      const dxWorld = (e.clientX - drag.startClient.x) / s.viewport.zoom;
      const dyWorld = (e.clientY - drag.startClient.y) / s.viewport.zoom;
      if (!drag.moved) {
        if (Math.abs(dxWorld) <= 0.5 && Math.abs(dyWorld) <= 0.5) return;
        drag.moved = true;
        cb.beginDragHistory();
      }
      const nextPt: FlowPoint = {
        x: snapValue(drag.initialPoint.x + dxWorld, s.snapToGrid, s.gridSize),
        y: snapValue(drag.initialPoint.y + dyWorld, s.snapToGrid, s.gridSize),
      };
      drag.currentPoint = nextPt;
      cb.moveEdgeWaypoint?.(drag.edgeId, drag.index, nextPt, false);
      return;
    }

    if (drag.kind === 'connect') {
      const connectDrag = drag;
      const dist = Math.hypot(e.clientX - connectDrag.startClient.x, e.clientY - connectDrag.startClient.y);
      if (!connectDrag.moved && dist >= 4) {
        connectDrag.moved = true;
      }
      if (!connectDrag.moved) return;
      const worldPt = clientToWorld(e.clientX, e.clientY, s.viewport);
      connectDrag.currentWorld = worldPt;

      const doc = dom.root.ownerDocument;
      const rootNode = typeof dom.root.getRootNode === 'function' ? dom.root.getRootNode() : null;
      const shadowUnder =
        rootNode && 'elementFromPoint' in rootNode
          ? (rootNode as ShadowRoot).elementFromPoint(e.clientX, e.clientY)
          : null;
      const under = (shadowUnder ?? doc.elementFromPoint(e.clientX, e.clientY)) as HTMLElement | null;
      const portEl = under?.closest<HTMLElement>('.pf-port') ?? null;

      let hovered: typeof connectDrag.hoveredTarget = null;
      let snapEnd = worldPt;
      let valid = true;

      if (portEl && portEl.dataset.nodeId) {
        const targetNodeId = portEl.dataset.nodeId;
        const targetPortId = portEl.dataset.portId;
        const srcNode = s.nodes.find((n) => n.id === connectDrag.sourceNodeId);
        const srcPort = srcNode?.ports?.find((p) => p.id === connectDrag.sourcePortId);
        const res =
          srcPort?.direction === 'in'
            ? canConnectPorts(
                s.nodes,
                s.edges,
                targetNodeId,
                targetPortId,
                connectDrag.sourceNodeId,
                connectDrag.sourcePortId
              )
            : canConnectPorts(
                s.nodes,
                s.edges,
                connectDrag.sourceNodeId,
                connectDrag.sourcePortId,
                targetNodeId,
                targetPortId
              );
        valid = res.compatible;
        hovered = { nodeId: targetNodeId, portId: targetPortId, valid: res.compatible, reason: res.reason };
        const tgtNode = s.nodes.find((n) => n.id === targetNodeId);
        const tgtPort = tgtNode?.ports?.find((p) => p.id === targetPortId);
        if (tgtNode) {
          const anchor = resolvePortAnchor(
            tgtNode,
            targetPortId,
            defaultSide(s.direction, tgtPort?.direction ?? 'in'),
            DEFAULT_NODE_WIDTH,
            DEFAULT_NODE_HEIGHT,
            s.direction
          );
          snapEnd = { x: anchor.x, y: anchor.y };
        }
      }

      connectDrag.hoveredTarget = hovered;
      cb.setPreview({
        portCandidates: connectDrag.candidates,
        draftEdge: {
          sourceNodeId: connectDrag.sourceNodeId,
          sourcePortId: connectDrag.sourcePortId,
          start: connectDrag.startWorld,
          end: snapEnd,
          valid,
        },
      });
      return;
    }

    if (drag.kind === 'reconnect') {
      const reconDrag = drag;
      const dist = Math.hypot(e.clientX - reconDrag.startClient.x, e.clientY - reconDrag.startClient.y);
      if (!reconDrag.moved && dist >= 4) {
        reconDrag.moved = true;
      }
      if (!reconDrag.moved) return;
      const worldPt = clientToWorld(e.clientX, e.clientY, s.viewport);
      reconDrag.currentWorld = worldPt;

      const doc = dom.root.ownerDocument;
      const rootNode = typeof dom.root.getRootNode === 'function' ? dom.root.getRootNode() : null;
      const shadowUnder =
        rootNode && 'elementFromPoint' in rootNode
          ? (rootNode as ShadowRoot).elementFromPoint(e.clientX, e.clientY)
          : null;
      const under = (shadowUnder ?? doc.elementFromPoint(e.clientX, e.clientY)) as HTMLElement | null;
      const portEl = under?.closest<HTMLElement>('.pf-port') ?? null;
      const nodeEl = !portEl ? under?.closest<HTMLElement>('.pf-node[data-node-id]') ?? null : null;

      let hovered: typeof reconDrag.hoveredTarget = null;
      let snapEnd = worldPt;
      let valid = true;
      const edge = s.edges.find((ed) => ed.id === reconDrag.edgeId);

      if (portEl && portEl.dataset.nodeId && edge) {
        const nodeId = portEl.dataset.nodeId;
        const portId = portEl.dataset.portId;
        const res =
          reconDrag.endpoint === 'source'
            ? canConnectPorts(s.nodes, s.edges, nodeId, portId, edge.targetNodeId, edge.targetPortId, reconDrag.edgeId)
            : canConnectPorts(s.nodes, s.edges, edge.sourceNodeId, edge.sourcePortId, nodeId, portId, reconDrag.edgeId);
        valid = res.compatible;
        hovered = { nodeId, portId, valid: res.compatible, reason: res.reason };
        const n = s.nodes.find((nd) => nd.id === nodeId);
        const p = n?.ports?.find((pt) => pt.id === portId);
        if (n) {
          const anchor = resolvePortAnchor(
            n,
            portId,
            defaultSide(s.direction, p?.direction ?? (reconDrag.endpoint === 'source' ? 'out' : 'in')),
            DEFAULT_NODE_WIDTH,
            DEFAULT_NODE_HEIGHT,
            s.direction
          );
          snapEnd = { x: anchor.x, y: anchor.y };
        }
      } else if (nodeEl && nodeEl.dataset.nodeId && edge) {
        const nodeId = nodeEl.dataset.nodeId;
        const res =
          reconDrag.endpoint === 'source'
            ? canConnectPorts(s.nodes, s.edges, nodeId, undefined, edge.targetNodeId, edge.targetPortId, reconDrag.edgeId)
            : canConnectPorts(s.nodes, s.edges, edge.sourceNodeId, edge.sourcePortId, nodeId, undefined, reconDrag.edgeId);
        valid = res.compatible;
        hovered = { nodeId, portId: undefined, valid: res.compatible, reason: res.reason };
      }

      reconDrag.hoveredTarget = hovered;
      cb.setPreview({
        portCandidates: reconDrag.candidates,
        pendingReconnect: { edgeId: reconDrag.edgeId, endpoint: reconDrag.endpoint },
        draftEdge: {
          sourceNodeId: edge?.sourceNodeId ?? reconDrag.edgeId,
          start: reconDrag.endpoint === 'source' ? snapEnd : reconDrag.fixedAnchor,
          end: reconDrag.endpoint === 'source' ? reconDrag.fixedAnchor : snapEnd,
          valid,
        },
      });
    }
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const session = drag;
    drag = null;
    const s = cb.getState();

    if (session.kind === 'node') {
      if (session.moved) {
        const finalMap = new Map<string, FlowPoint>();
        for (const id of session.initialPositions.keys()) {
          const current = s.nodes.find((n) => n.id === id);
          if (current) finalMap.set(id, { x: current.x, y: current.y });
        }
        cb.moveNodes(finalMap, true, 'move', []);
      } else {
        cb.setPreview({ guides: [] });
        cb.cancelPendingHistory();
        if (session.narrowToNodeId) {
          cb.setSelection([session.narrowToNodeId], []);
        }
      }
      return;
    }

    if (session.kind === 'marquee') {
      const rx = Math.min(session.startScreen.x, session.currentScreen.x);
      const ry = Math.min(session.startScreen.y, session.currentScreen.y);
      const rw = Math.abs(session.currentScreen.x - session.startScreen.x);
      const rh = Math.abs(session.currentScreen.y - session.startScreen.y);
      const worldLeft = (rx - s.viewport.x) / s.viewport.zoom;
      const worldTop = (ry - s.viewport.y) / s.viewport.zoom;
      const worldRight = (rx + rw - s.viewport.x) / s.viewport.zoom;
      const worldBottom = (ry + rh - s.viewport.y) / s.viewport.zoom;

      const hitIds: string[] = [];
      for (const n of s.nodes) {
        const { width: nw, height: nh } = resolveNodeSize(n, DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT);
        const intersects =
          n.x < worldRight && n.x + nw > worldLeft && n.y < worldBottom && n.y + nh > worldTop;
        if (intersects) hitIds.push(n.id);
      }
      cb.setPreview({ marqueeRect: null });
      cb.setSelection(hitIds, []);
      return;
    }

    if (session.kind === 'connect') {
      if (!session.moved) {
        activatePortForConnect(s, session.sourceNodeId, session.sourcePortId);
        return;
      }
      pendingConnect = null;
      cb.setPreview({ draftEdge: null, portCandidates: new Map(), pendingPortKey: null });
      if (session.hoveredTarget) {
        if (!session.hoveredTarget.valid) {
          cb.rejectPortConnection(session.hoveredTarget.reason ?? 'Ports are incompatible.');
          return;
        }
        commitPortConnection(
          s,
          session.sourceNodeId,
          session.sourcePortId,
          session.hoveredTarget.nodeId,
          session.hoveredTarget.portId
        );
      }
      return;
    }

    if (session.kind === 'resize') {
      if (session.moved) {
        cb.resizeNode?.(session.nodeId, session.currentSize, true);
      } else {
        cb.cancelPendingHistory();
      }
      return;
    }

    if (session.kind === 'waypoint') {
      if (session.moved) {
        cb.moveEdgeWaypoint?.(session.edgeId, session.index, session.currentPoint, true);
      } else {
        cb.cancelPendingHistory();
      }
      return;
    }

    if (session.kind === 'reconnect') {
      if (!session.moved) {
        if (pendingReconnect?.edgeId === session.edgeId && pendingReconnect.endpoint === session.endpoint) {
          clearPendingConnect(true);
        } else {
          pendingReconnect = { edgeId: session.edgeId, endpoint: session.endpoint };
          cb.setPreview({
            portCandidates: session.candidates,
            pendingReconnect,
            draftEdge: null,
          });
          const edge = s.edges.find((ed) => ed.id === session.edgeId);
          cb.announceStatus?.(
            cb.getMessages().reconnectStarted
              .replace('{endpoint}', session.endpoint)
              .replace('{edge}', edge?.label || session.edgeId)
          );
        }
        return;
      }
      pendingReconnect = null;
      cb.setPreview({ draftEdge: null, portCandidates: new Map(), pendingPortKey: null, pendingReconnect: null });
      if (session.hoveredTarget) {
        if (!session.hoveredTarget.valid) {
          cb.rejectPortConnection(session.hoveredTarget.reason ?? 'Ports are incompatible.');
          return;
        }
        commitReconnectToNodePort(
          session.edgeId,
          session.endpoint,
          session.hoveredTarget.nodeId,
          session.hoveredTarget.portId
        );
      }
    }
  };

  const onPointerCancel = (e: PointerEvent): void => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const session = drag;
    drag = null;

    if (session.kind === 'node') {
      cb.setPreview({ guides: [] });
      if (session.moved) {
        cb.moveNodes(session.initialPositions, false, 'move');
      }
      cb.cancelPendingHistory();
      return;
    }

    if (session.kind === 'resize') {
      if (session.moved) {
        cb.resizeNode?.(session.nodeId, session.initialSize, false);
      }
      cb.cancelPendingHistory();
      return;
    }

    if (session.kind === 'waypoint') {
      if (session.moved) {
        cb.setEdgeWaypoints?.(session.edgeId, session.initialWaypoints, false);
      }
      cb.cancelPendingHistory();
      return;
    }

    if (session.kind === 'connect' || session.kind === 'reconnect') {
      pendingConnect = null;
      pendingReconnect = null;
      cb.setPreview({ draftEdge: null, portCandidates: new Map(), pendingPortKey: null, pendingReconnect: null });
      return;
    }

    if (session.kind === 'marquee') {
      cb.setPreview({ marqueeRect: null });
      return;
    }

    if (session.kind === 'pan') {
      cb.setViewport(session.startViewport);
    }
  };

  const onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    cb.zoomBy(factor, { x: e.clientX, y: e.clientY });
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    const targetEl = e.target as HTMLElement | null;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      cb.setFindPanelVisible?.(true);
      const findInput = dom.findPanel.querySelector<HTMLInputElement>('[data-pf-find-input]');
      findInput?.focus({ preventScroll: true });
      return;
    }
    if (e.key === 'Escape' && targetEl && dom.findPanel.contains(targetEl)) {
      e.preventDefault();
      cb.setFindPanelVisible?.(false);
      dom.viewport.focus({ preventScroll: true });
      return;
    }
    const targetTag = targetEl?.tagName?.toUpperCase();
    if (
      targetTag === 'INPUT' ||
      targetTag === 'TEXTAREA' ||
      targetTag === 'SELECT' ||
      targetEl?.isContentEditable
    ) {
      return;
    }
    const s = cb.getState();
    const targetWaypointAdd = (e.target as Element | null)?.closest<SVGElement>('.pf-edge-waypoint-add');
    if (targetWaypointAdd && (e.key === 'Enter' || e.key === ' ') && s.editable) {
      const edgeId = targetWaypointAdd.getAttribute('data-edge-id');
      if (edgeId) {
        e.preventDefault();
        e.stopPropagation();
        cb.addEdgeWaypoint?.(edgeId);
      }
      return;
    }
    const targetWaypoint = (e.target as Element | null)?.closest<SVGElement>('.pf-edge-waypoint');
    if (targetWaypoint && s.editable) {
      const edgeId = targetWaypoint.getAttribute('data-edge-id');
      const idx = Number(targetWaypoint.getAttribute('data-waypoint-index') ?? '-1');
      if (edgeId && idx >= 0) {
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          e.stopPropagation();
          cb.removeEdgeWaypoint?.(edgeId, idx);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          cb.focusEdge?.(edgeId);
          return;
        }
      }
    }
    const targetEdgeForKey = (e.target as Element | null)?.closest<SVGElement>('.pf-edge-group[data-edge-id]');
    if (targetEdgeForKey && s.editable) {
      const edgeId = targetEdgeForKey.dataset.edgeId;
      if (edgeId) {
        if (e.key.toLowerCase() === 'b' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          e.stopPropagation();
          cb.addEdgeWaypoint?.(edgeId);
          return;
        }
        if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          e.stopPropagation();
          cb.resetEdgeWaypoints?.(edgeId);
          return;
        }
      }
    }
    const targetHandle = (e.target as Element | null)?.closest<SVGElement>('.pf-edge-handle');
    if (targetHandle && (e.key === 'Enter' || e.key === ' ') && s.editable) {
      const edgeId = targetHandle.getAttribute('data-edge-id');
      const endpoint = targetHandle.getAttribute('data-endpoint') as 'source' | 'target' | null;
      if (edgeId && (endpoint === 'source' || endpoint === 'target')) {
        e.preventDefault();
        e.stopPropagation();
        if (pendingReconnect?.edgeId === edgeId && pendingReconnect.endpoint === endpoint) {
          clearPendingConnect(true);
        } else {
          pendingConnect = null;
          pendingReconnect = { edgeId, endpoint };
          const candidates = computeReconnectCandidates(s, edgeId, endpoint);
          cb.setPreview({ portCandidates: candidates, pendingReconnect, pendingPortKey: null, draftEdge: null });
          const edge = s.edges.find((ed) => ed.id === edgeId);
          cb.announceStatus?.(
            cb.getMessages().reconnectStarted
              .replace('{endpoint}', endpoint)
              .replace('{edge}', edge?.label || edgeId)
          );
        }
        return;
      }
    }
    const targetPort = (e.target as HTMLElement | null)?.closest<HTMLElement>('.pf-port');
    if (targetPort && (e.key === 'Enter' || e.key === ' ') && s.editable) {
      const nodeId = targetPort.dataset.nodeId;
      if (nodeId) {
        e.preventDefault();
        e.stopPropagation();
        activatePortForConnect(s, nodeId, targetPort.dataset.portId);
        return;
      }
    }
    if (e.key === 'Enter' || e.key === ' ') {
      const targetNode = (e.target as Element | null)?.closest<HTMLElement>('.pf-node[data-node-id]');
      if (targetNode) {
        const nodeId = targetNode.dataset.nodeId;
        if (nodeId) {
          e.preventDefault();
          if (e.shiftKey || e.metaKey || e.ctrlKey) {
            const next = new Set(s.selectedNodeIds);
            if (next.has(nodeId)) next.delete(nodeId);
            else next.add(nodeId);
            cb.setSelection([...next], []);
          } else {
            cb.setSelection([nodeId], []);
          }
          return;
        }
      }
      const targetEdge = (e.target as Element | null)?.closest<SVGElement>('.pf-edge-group[data-edge-id]');
      if (targetEdge) {
        const edgeId = targetEdge.dataset.edgeId;
        if (edgeId) {
          e.preventDefault();
          if (e.shiftKey || e.metaKey || e.ctrlKey) {
            const next = new Set(s.selectedEdgeIds);
            if (next.has(edgeId)) next.delete(edgeId);
            else next.add(edgeId);
            cb.setSelection([], [...next]);
          } else {
            cb.setSelection([], [edgeId]);
          }
          return;
        }
      }
    }
    const isMeta = e.ctrlKey || e.metaKey;

    if (isMeta && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      cb.undo();
      return;
    }
    if ((isMeta && e.key.toLowerCase() === 'y') || (isMeta && e.key.toLowerCase() === 'z' && e.shiftKey)) {
      e.preventDefault();
      e.stopPropagation();
      cb.redo();
      return;
    }
    if (isMeta && e.key.toLowerCase() === 'c' && !e.shiftKey && !e.altKey) {
      if (s.selectedNodeIds.size > 0) {
        e.preventDefault();
        e.stopPropagation();
        cb.copySelection?.();
      }
      return;
    }
    if (isMeta && e.key.toLowerCase() === 'v' && !e.shiftKey && !e.altKey && s.editable) {
      e.preventDefault();
      e.stopPropagation();
      cb.pasteClipboard?.();
      return;
    }
    if (isMeta && e.key.toLowerCase() === 'd' && !e.shiftKey && !e.altKey && s.editable) {
      if (s.selectedNodeIds.size > 0) {
        e.preventDefault();
        e.stopPropagation();
        cb.duplicateSelection?.();
      }
      return;
    }

    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      cb.zoomBy(1.15);
      return;
    }
    if (e.key === '-') {
      e.preventDefault();
      cb.zoomBy(1 / 1.15);
      return;
    }
    if (e.key === '0') {
      e.preventDefault();
      cb.fitView();
      return;
    }
    if (e.key === 'Escape') {
      if (pendingConnect || pendingReconnect) {
        e.preventDefault();
        clearPendingConnect(true);
        return;
      }
      if (!dom.findPanel.hidden) {
        e.preventDefault();
        cb.setFindPanelVisible?.(false);
        return;
      }
      if (cb.isFullscreen()) {
        e.preventDefault();
        e.stopPropagation();
        cb.toggleFullscreen();
        return;
      }
      cb.setSelection([], []);
      return;
    }

    if ((e.key === 'Delete' || e.key === 'Backspace') && s.editable) {
      if (s.selectedNodeIds.size > 0 || s.selectedEdgeIds.size > 0) {
        e.preventDefault();
        cb.deleteSelection();
      }
      return;
    }

    if (
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight' ||
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown'
    ) {
      if (targetEl?.closest('.pf-text-view')) {
        return;
      }
      const waypointEl = targetEl?.closest<SVGElement>('.pf-edge-waypoint');
      if (waypointEl && s.editable) {
        const edgeId = waypointEl.getAttribute('data-edge-id');
        const idx = Number(waypointEl.getAttribute('data-waypoint-index') ?? '-1');
        const edge = edgeId ? s.edges.find((ed) => ed.id === edgeId) : undefined;
        const wp = edge?.waypoints?.[idx];
        if (edgeId && wp) {
          e.preventDefault();
          const step = e.shiftKey ? Math.max(20, s.gridSize * 2) : Math.max(8, s.gridSize);
          const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          cb.moveEdgeWaypoint?.(edgeId, idx, { x: wp.x + dx, y: wp.y + dy }, true);
          cb.focusEdgeWaypoint?.(edgeId, idx);
          return;
        }
      }
      const resizeHandle = targetEl?.closest<HTMLElement>('.pf-resize-handle');
      if (resizeHandle && s.editable) {
        const nodeId = resizeHandle.dataset.nodeId;
        const node = s.nodes.find((n) => n.id === nodeId);
        if (node && !node.locked) {
          e.preventDefault();
          const cur = resolveNodeSize(node, DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT);
          const step = e.shiftKey ? Math.max(20, s.gridSize * 2) : Math.max(8, s.gridSize);
          const dw = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const dh = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          cb.resizeNode?.(
            node.id,
            {
              width: Math.max(64, cur.width + dw),
              height: Math.max(40, cur.height + dh),
            },
            true
          );
          return;
        }
      }
      if (e.altKey && e.shiftKey && s.editable && s.selectedNodeIds.size > 0) {
        e.preventDefault();
        const delta = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1;
        cb.moveSelectionBetweenGroups?.(delta);
        return;
      }
      if (e.altKey || !s.editable || s.selectedNodeIds.size === 0) {
        e.preventDefault();
        const panStep = e.shiftKey ? 120 : 48;
        const dx = e.key === 'ArrowLeft' ? panStep : e.key === 'ArrowRight' ? -panStep : 0;
        const dy = e.key === 'ArrowUp' ? panStep : e.key === 'ArrowDown' ? -panStep : 0;
        cb.panBy(dx, dy);
        return;
      }
      e.preventDefault();
      const step = e.shiftKey ? Math.max(20, s.gridSize * 2) : Math.max(8, s.gridSize);
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      cb.nudgeSelection(dx, dy);
    }
  };

  const onFindInput = (e: Event): void => {
    const target = e.target as HTMLElement | null;
    if (target?.getAttribute('data-pf-find-input') === 'true') {
      cb.searchNodes?.((target as HTMLInputElement).value);
    }
  };

  const onFindClick = (e: MouseEvent): void => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (target.closest('[data-pf-find-close]')) {
      cb.setFindPanelVisible?.(false);
      return;
    }
    if (target.closest('[data-pf-find-restore]')) {
      cb.restoreViewportBeforeSearch?.();
      return;
    }
    const hitBtn = target.closest<HTMLButtonElement>('[data-pf-find-hit]');
    if (hitBtn) {
      const nodeId = hitBtn.getAttribute('data-pf-find-hit');
      if (nodeId) cb.focusSearchResult?.(nodeId);
      return;
    }
    const traceBtn = target.closest<HTMLButtonElement>('[data-pf-trace]');
    if (traceBtn) {
      const dir = traceBtn.getAttribute('data-pf-trace') as 'incoming' | 'outgoing' | 'both' | 'clear';
      if (dir === 'clear') {
        cb.clearHighlight?.();
      } else {
        const nodeId = traceBtn.getAttribute('data-pf-trace-node');
        if (nodeId) cb.traceDependencies?.(nodeId, dir);
      }
    }
  };

  const onDblClick = (e: MouseEvent): void => {
    const s = cb.getState();
    if (!s.editable) return;
    const target = e.target as Element | null;
    const hit = target?.closest<SVGElement>('.pf-edge-group[data-edge-id], .pf-edge-hit[data-edge-id]');
    const edgeId = hit?.dataset.edgeId;
    if (!edgeId) return;
    e.preventDefault();
    cb.addEdgeWaypoint?.(edgeId, clientToWorld(e.clientX, e.clientY, s.viewport));
  };

  dom.toolbar.addEventListener('click', onToolbarClick);
  dom.moveBar.addEventListener('click', onMoveBarClick);
  dom.textView.addEventListener('click', onTextViewClick);
  dom.findPanel.addEventListener('input', onFindInput);
  dom.findPanel.addEventListener('click', onFindClick);
  dom.viewport.addEventListener('pointerdown', onPointerDown);
  dom.viewport.addEventListener('dblclick', onDblClick);
  dom.viewport.addEventListener('wheel', onWheel, { passive: false });
  dom.root.addEventListener('keydown', onKeyDown);
  win?.addEventListener('pointermove', onPointerMove);
  win?.addEventListener('pointerup', onPointerUp);
  win?.addEventListener('pointercancel', onPointerCancel);

  return () => {
    dom.toolbar.removeEventListener('click', onToolbarClick);
    dom.moveBar.removeEventListener('click', onMoveBarClick);
    dom.textView.removeEventListener('click', onTextViewClick);
    dom.findPanel.removeEventListener('input', onFindInput);
    dom.findPanel.removeEventListener('click', onFindClick);
    dom.viewport.removeEventListener('pointerdown', onPointerDown);
    dom.viewport.removeEventListener('dblclick', onDblClick);
    dom.viewport.removeEventListener('wheel', onWheel);
    dom.root.removeEventListener('keydown', onKeyDown);
    win?.removeEventListener('pointermove', onPointerMove);
    win?.removeEventListener('pointerup', onPointerUp);
    win?.removeEventListener('pointercancel', onPointerCancel);
  };
}
