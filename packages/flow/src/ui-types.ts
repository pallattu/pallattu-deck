import type {
  FlowDependencyTrace,
  FlowNodeSearchMatch,
  FlowTraceDirection,
} from './search.js';
import type {
  FlowEdge,
  FlowEdgeRouting,
  FlowGitGraph,
  FlowGraphConfig,
  FlowGroup,
  FlowJourneyDiagram,
  FlowLayoutDirection,
  FlowLayoutMode,
  FlowNode,
  FlowPacketDiagram,
  FlowQuadrantDiagram,
  FlowSequenceDiagram,
  FlowTimelineDiagram,
  FlowTimingDiagram,
} from './types.js';

export type { FlowDependencyTrace, FlowNodeSearchMatch, FlowTraceDirection };

export interface FlowReconnectEdgeResult {
  ok: boolean;
  edge?: FlowEdge;
  reason?: string;
}

export type FlowTheme = 'light' | 'dark';

export type FlowTextDirection = 'ltr' | 'rtl';

export interface FlowViewport {
  x: number;
  y: number;
  zoom: number;
}

export type FlowChangeAction =
  | 'move'
  | 'connect'
  | 'delete'
  | 'layout'
  | 'keyboard'
  | 'undo'
  | 'redo'
  | 'api'
  | 'add'
  | 'edit'
  | 'dsl';

export interface FlowChangeEvent {
  nodes: FlowNode[];
  edges: FlowEdge[];
  groups: FlowGroup[];
  action: FlowChangeAction;
  affectedIds: string[];
}

export interface FlowSelectionChangeEvent {
  nodeIds: string[];
  edgeIds: string[];
}

export interface FlowConnectEvent {
  edge: FlowEdge;
  edges: FlowEdge[];
}

export interface FlowAlignmentGuide {
  orientation: 'vertical' | 'horizontal';
  position: number;
  start: number;
  end: number;
}

export interface FlowMessages {
  toolbarLabel: string;
  canvasRegion: string;
  minimapLabel: string;
  zoomIn: string;
  zoomOut: string;
  fitView: string;
  autoLayout: string;
  undo: string;
  redo: string;
  exportSvg: string;
  showMinimapButton: string;
  hideMinimapButton: string;
  minimapShown: string;
  minimapHidden: string;
  textViewButton: string;
  textViewLabel: string;
  textViewShown: string;
  textViewHidden: string;
  moveSelectionLabel: string;
  moveLeft: string;
  moveRight: string;
  moveUp: string;
  moveDown: string;
  panAnnouncement: string;
  enterFullscreen: string;
  exitFullscreen: string;
  fullscreenEntered: string;
  fullscreenExited: string;
  lockedNode: string;
  lockedBadge: string;
  movedNodes: string;
  connectedEdge: string;
  connectionStarted: string;
  connectionCancelled: string;
  reconnectStarted: string;
  reconnectCancelled: string;
  reconnectedEdge: string;
  reconnectSourceHandle: string;
  reconnectTargetHandle: string;
  waypointHandleLabel: string;
  addWaypointHandle: string;
  updatedWaypoints: string;
  resetWaypoints: string;
  findButton: string;
  findLabel: string;
  findPlaceholder: string;
  findNoMatches: string;
  findResultsCount: string;
  traceIncoming: string;
  traceOutgoing: string;
  traceBoth: string;
  traceClear: string;
  traceEmpty: string;
  restoreView: string;
  restoredView: string;
  closeFind: string;
  copiedSelection: string;
  pastedSelection: string;
  duplicatedSelection: string;
  groupCreated: string;
  groupCollapsed: string;
  groupExpanded: string;
  groupUngrouped: string;
  groupCycleRejected: string;
  movedLane: string;
  alignedSelection: string;
  distributedSelection: string;
  matchedSelectionSize: string;
  resizedNode: string;
  resizeHandleLabel: string;
  collapseGroupLabel: string;
  expandGroupLabel: string;
  incompatiblePorts: string;
  nodesHeading: string;
  connectionsHeading: string;
  groupsHeading: string;
  deletedSelection: string;
  layoutApplied: string;
  undone: string;
  redone: string;
  zoomChanged: string;
  selectedCount: string;
  exportedSvg: string;
  addedNode: string;
  updatedNode: string;
  updatedEdge: string;
  nodeAriaRoleDescription: string;
  portLabel: string;
}

export const defaultFlowMessages: FlowMessages = {
  toolbarLabel: 'Flow canvas controls',
  canvasRegion: 'Interactive node graph',
  minimapLabel: 'Graph minimap overview',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fitView: 'Fit view',
  autoLayout: 'Auto layout',
  undo: 'Undo',
  redo: 'Redo',
  exportSvg: 'Export SVG',
  showMinimapButton: 'Show minimap',
  hideMinimapButton: 'Hide minimap',
  minimapShown: 'Minimap shown',
  minimapHidden: 'Minimap hidden',
  textViewButton: 'Text view',
  textViewLabel: 'Diagram text outline',
  textViewShown: 'Text view shown',
  textViewHidden: 'Text view hidden',
  moveSelectionLabel: 'Move selected nodes',
  moveLeft: 'Move left',
  moveRight: 'Move right',
  moveUp: 'Move up',
  moveDown: 'Move down',
  panAnnouncement: 'Panned canvas',
  enterFullscreen: 'Enter fullscreen',
  exitFullscreen: 'Exit fullscreen',
  fullscreenEntered: 'Entered fullscreen mode',
  fullscreenExited: 'Exited fullscreen mode',
  lockedNode: '{label} is locked',
  lockedBadge: 'Locked',
  movedNodes: 'Moved {count} nodes',
  connectedEdge: 'Connected {source} to {target}',
  connectionStarted: 'Connection started. Activate a compatible target port or press Escape to cancel.',
  connectionCancelled: 'Connection cancelled.',
  reconnectStarted: 'Reconnecting {endpoint} endpoint of {edge}. Activate a compatible port or press Escape to cancel.',
  reconnectCancelled: 'Reconnection cancelled.',
  reconnectedEdge: 'Reconnected connection {label}',
  reconnectSourceHandle: 'Reconnect source of {label}',
  reconnectTargetHandle: 'Reconnect target of {label}',
  waypointHandleLabel: 'Bend point {index} of {label}',
  addWaypointHandle: 'Add bend to {label}',
  updatedWaypoints: 'Updated bends on {label}',
  resetWaypoints: 'Reset bends on {label}',
  findButton: 'Find',
  findLabel: 'Find nodes and trace dependencies',
  findPlaceholder: 'Find by ID, label, type, or field...',
  findNoMatches: 'No matches',
  findResultsCount: '{count} matches',
  traceIncoming: 'Incoming',
  traceOutgoing: 'Outgoing',
  traceBoth: 'Both',
  traceClear: 'Clear',
  traceEmpty: 'Select a node to trace paths',
  restoreView: 'Restore view',
  restoredView: 'Restored prior viewport',
  closeFind: 'Close',
  copiedSelection: 'Copied {count} nodes',
  pastedSelection: 'Pasted {count} nodes',
  duplicatedSelection: 'Duplicated {count} nodes',
  groupCreated: 'Created group {label}',
  groupCollapsed: 'Collapsed group {label}',
  groupExpanded: 'Expanded group {label}',
  groupUngrouped: 'Ungrouped {label}',
  groupCycleRejected: 'Cannot nest group: circular hierarchy is not allowed.',
  movedLane: 'Moved {count} nodes to {label}',
  alignedSelection: 'Aligned {count} nodes',
  distributedSelection: 'Distributed {count} nodes',
  matchedSelectionSize: 'Matched size for {count} nodes',
  resizedNode: 'Resized {label}',
  resizeHandleLabel: 'Resize {label}',
  collapseGroupLabel: 'Collapse group {label}',
  expandGroupLabel: 'Expand group {label}',
  incompatiblePorts: 'Cannot connect ports: {reason}',
  nodesHeading: 'Nodes',
  connectionsHeading: 'Connections',
  groupsHeading: 'Groups',
  deletedSelection: 'Deleted selection',
  layoutApplied: 'Auto layout applied',
  undone: 'Undid flow change',
  redone: 'Redid flow change',
  zoomChanged: 'Zoom {percent}%',
  selectedCount: 'Selected {nodes} nodes and {edges} edges',
  exportedSvg: 'Exported SVG markup',
  addedNode: 'Added {label}',
  updatedNode: 'Updated {label}',
  updatedEdge: 'Updated connection {label}',
  nodeAriaRoleDescription: 'Flow node',
  portLabel: '{direction} port {label}',
};

export interface FlowOptions {
  nodes: FlowNode[];
  edges: FlowEdge[];
  groups?: FlowGroup[];
  sequence?: FlowSequenceDiagram;
  gitGraph?: FlowGitGraph;
  timeline?: FlowTimelineDiagram;
  journey?: FlowJourneyDiagram;
  packet?: FlowPacketDiagram;
  quadrant?: FlowQuadrantDiagram;
  timing?: FlowTimingDiagram;
  layoutMode?: FlowLayoutMode;
  direction?: FlowLayoutDirection;
  diagramKind?: string;
  defaultRouting?: FlowEdgeRouting;
  theme?: FlowTheme;
  dir?: FlowTextDirection;
  editable?: boolean;
  snapToGrid?: boolean;
  gridSize?: number;
  showGrid?: boolean;
  showMinimap?: boolean;
  showToolbar?: boolean;
  showFullscreen?: boolean;
  minZoom?: number;
  maxZoom?: number;
  viewport?: Partial<FlowViewport>;
  documentId?: string;
  documentTitle?: string;
  documentMetadata?: Record<string, unknown>;
  messages?: Partial<FlowMessages>;
  onChange?: (event: FlowChangeEvent) => void;
  onSelect?: (event: FlowSelectionChangeEvent) => void;
  onConnect?: (event: FlowConnectEvent) => void;
  onViewportChange?: (viewport: FlowViewport) => void;
  onFullscreenChange?: (fullscreen: boolean) => void;
  onDirtyChange?: (dirty: boolean, snapshot: FlowGraphConfig) => void;
  onError?: (error: Error) => void;
}

export interface FlowState {
  nodes: FlowNode[];
  edges: FlowEdge[];
  groups: FlowGroup[];
  sequence?: FlowSequenceDiagram;
  gitGraph?: FlowGitGraph;
  timeline?: FlowTimelineDiagram;
  journey?: FlowJourneyDiagram;
  packet?: FlowPacketDiagram;
  quadrant?: FlowQuadrantDiagram;
  timing?: FlowTimingDiagram;
  layoutMode?: FlowLayoutMode;
  direction: FlowLayoutDirection;
  diagramKind?: string;
  documentId?: string;
  documentTitle?: string;
  documentMetadata?: Record<string, unknown>;
  dirty: boolean;
  findPanelOpen: boolean;
  searchQuery: string;
  activeTrace: FlowDependencyTrace | null;
  viewport: FlowViewport;
  showMinimap: boolean;
  fullscreen: boolean;
  selectedNodeIds: string[];
  selectedEdgeIds: string[];
  canUndo: boolean;
  canRedo: boolean;
}

/** @deprecated Use `FlowOptions` instead. */
export type PallattuFlowOptions = FlowOptions;
/** @deprecated Use `FlowState` instead. */
export type PallattuFlowState = FlowState;

export interface FlowSnapshot {
  nodes: FlowNode[];
  edges: FlowEdge[];
  groups: FlowGroup[];
  sequence?: FlowSequenceDiagram;
  gitGraph?: FlowGitGraph;
  timeline?: FlowTimelineDiagram;
  journey?: FlowJourneyDiagram;
  packet?: FlowPacketDiagram;
  quadrant?: FlowQuadrantDiagram;
  timing?: FlowTimingDiagram;
  layoutMode?: FlowLayoutMode;
  direction?: FlowLayoutDirection;
  diagramKind?: string;
}

function deepCloneSnapshotValue<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return new Date(value.getTime()) as T;
  }
  if (Array.isArray(value)) {
    const arr = new Array<unknown>(value.length);
    for (let i = 0; i < value.length; i++) {
      arr[i] = deepCloneSnapshotValue(value[i]);
    }
    return arr as T;
  }
  const src = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(src)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    const prop = src[key];
    if (prop !== undefined) {
      out[key] = deepCloneSnapshotValue(prop);
    }
  }
  return out as T;
}

export function cloneFlowSnapshot(snapshot: FlowSnapshot): FlowSnapshot {
  return {
    nodes: deepCloneSnapshotValue(snapshot.nodes),
    edges: deepCloneSnapshotValue(snapshot.edges),
    groups: deepCloneSnapshotValue(snapshot.groups ?? []),
    ...(snapshot.direction ? { direction: snapshot.direction } : {}),
    ...(snapshot.diagramKind ? { diagramKind: snapshot.diagramKind } : {}),
    ...(snapshot.layoutMode ? { layoutMode: snapshot.layoutMode } : {}),
    ...(snapshot.sequence ? { sequence: deepCloneSnapshotValue(snapshot.sequence) } : {}),
    ...(snapshot.gitGraph ? { gitGraph: deepCloneSnapshotValue(snapshot.gitGraph) } : {}),
    ...(snapshot.timeline ? { timeline: deepCloneSnapshotValue(snapshot.timeline) } : {}),
    ...(snapshot.journey ? { journey: deepCloneSnapshotValue(snapshot.journey) } : {}),
    ...(snapshot.packet ? { packet: deepCloneSnapshotValue(snapshot.packet) } : {}),
    ...(snapshot.quadrant ? { quadrant: deepCloneSnapshotValue(snapshot.quadrant) } : {}),
    ...(snapshot.timing ? { timing: deepCloneSnapshotValue(snapshot.timing) } : {}),
  };
}
