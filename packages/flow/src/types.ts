export type FlowPortDirection = 'in' | 'out';

export type FlowPortSide = 'left' | 'right' | 'top' | 'bottom';

export type FlowLayoutDirection = 'LR' | 'RL' | 'TB' | 'BT';

export type FlowLayoutMode = 'hierarchical' | 'swimlane';

export type FlowEdgeRouting = 'bezier' | 'orthogonal' | 'straight';

export type FlowNodeShape =
  | 'rect'
  | 'rounded'
  | 'stadium'
  | 'diamond'
  | 'cylinder'
  | 'hexagon'
  | 'circle'
  | 'entity'
  | 'class'
  | 'object'
  | 'package'
  | 'interactionFrame'
  | 'sendSignal'
  | 'acceptEvent'
  | 'syncBar';

export interface FlowEntityField {
  name: string;
  type?: string;
  key?: 'PK' | 'FK' | 'UK';
  nullable?: boolean;
}

export type FlowClassVisibility = '+' | '-' | '#' | '~';

export interface FlowClassMember {
  name: string;
  type?: string;
  params?: string;
  visibility?: FlowClassVisibility;
  static?: boolean;
}

export interface FlowObjectSlot {
  name: string;
  value: string;
  type?: string;
}

export type FlowEdgeLineStyle = 'solid' | 'dashed' | 'dotted';

export type FlowEdgeStrokeWidth = 'normal' | 'thick';

export type FlowEdgeMarker =
  | 'none'
  | 'arrow'
  | 'openArrow'
  | 'openTriangle'
  | 'filledTriangle'
  | 'diamond'
  | 'openDiamond'
  | 'circle'
  | 'lollipop'
  | 'socket'
  | 'one'
  | 'many'
  | 'zeroOrOne'
  | 'zeroOrMany';

export type FlowNodeIcon =
  | 'cloud'
  | 'region'
  | 'vpc'
  | 'cluster'
  | 'pod'
  | 'service'
  | 'gateway'
  | 'lb'
  | 'db'
  | 'cache'
  | 'queue'
  | 'storage'
  | 'cdn'
  | 'firewall'
  | 'function'
  | 'user'
  | 'actor'
  | 'start'
  | 'end'
  | 'timer'
  | 'message'
  | 'error'
  | 'script'
  | 'xor'
  | 'and'
  | 'or'
  | 'component';

export interface FlowPort {
  id: string;
  label?: string;
  direction: FlowPortDirection;
  side?: FlowPortSide;
  dataType?: string;
  maxConnections?: number;
}

export interface FlowNode {
  id: string;
  label: string;
  subtitle?: string;
  type?: string;
  icon?: FlowNodeIcon;
  shape?: FlowNodeShape;
  stereotype?: string;
  fields?: FlowEntityField[];
  attributes?: FlowClassMember[];
  methods?: FlowClassMember[];
  slots?: FlowObjectSlot[];
  interactionLines?: string[];
  color?: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  groupId?: string;
  ports?: FlowPort[];
  locked?: boolean;
  data?: Record<string, unknown>;
}

export interface FlowGroup {
  id: string;
  label: string;
  variant?: 'default' | 'package' | 'composite';
  parentGroupId?: string;
  collapsed?: boolean;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  padding?: number;
  color?: string;
}

export interface FlowEdge {
  id: string;
  sourceNodeId: string;
  sourcePortId?: string;
  targetNodeId: string;
  targetPortId?: string;
  label?: string;
  sourceLabel?: string;
  targetLabel?: string;
  waypoints?: FlowPoint[];
  routing?: FlowEdgeRouting;
  lineStyle?: FlowEdgeLineStyle;
  strokeWidth?: FlowEdgeStrokeWidth;
  markerStart?: FlowEdgeMarker;
  markerEnd?: FlowEdgeMarker;
  animated?: boolean;
  data?: Record<string, unknown>;
}

export type FlowSequenceParticipantKind =
  | 'participant'
  | 'actor'
  | 'database'
  | 'queue'
  | 'service';

export interface FlowSequenceParticipant {
  id: string;
  label: string;
  kind?: FlowSequenceParticipantKind;
  color?: string;
}

export type FlowSequenceArrowStyle = 'sync' | 'async' | 'reply' | 'replyAsync';

export interface FlowSequenceMessage {
  id: string;
  from: string;
  to: string;
  label: string;
  style?: FlowSequenceArrowStyle;
  activateTarget?: boolean;
  deactivateSource?: boolean;
}

export type FlowSequenceFrameKind = 'alt' | 'opt' | 'loop' | 'par' | 'critical';

export interface FlowSequenceFrameDivider {
  beforeMessageIndex: number;
  label?: string;
}

export interface FlowSequenceFrame {
  id: string;
  kind: FlowSequenceFrameKind;
  label?: string;
  startMessageIndex: number;
  endMessageIndex: number;
  dividers?: FlowSequenceFrameDivider[];
}

export type FlowSequenceNotePlacement = 'left' | 'right' | 'over';

export interface FlowSequenceNote {
  id: string;
  placement: FlowSequenceNotePlacement;
  participants: string[];
  text: string;
  afterMessageIndex: number;
}

export interface FlowSequenceDiagram {
  participants: FlowSequenceParticipant[];
  messages: FlowSequenceMessage[];
  frames?: FlowSequenceFrame[];
  notes?: FlowSequenceNote[];
}

export type FlowGitCommitType = 'normal' | 'reverse' | 'highlight';

export interface FlowGitBranch {
  name: string;
  color?: string;
  order?: number;
}

export interface FlowGitCommit {
  id: string;
  branch: string;
  label?: string;
  type?: FlowGitCommitType;
  tag?: string;
  parents?: string[];
  cherryPickFrom?: string;
}

export interface FlowGitGraph {
  mainBranchName?: string;
  orientation?: 'LR' | 'TB';
  branches: FlowGitBranch[];
  commits: FlowGitCommit[];
}

export interface FlowTimelinePeriod {
  id: string;
  label: string;
  events: string[];
}

export interface FlowTimelineSection {
  id: string;
  title: string;
  color?: string;
  periods: FlowTimelinePeriod[];
}

export interface FlowTimelineDiagram {
  title?: string;
  sections: FlowTimelineSection[];
}

export interface FlowJourneyTask {
  id: string;
  label: string;
  score: number;
  actors: string[];
}

export interface FlowJourneySection {
  id: string;
  title: string;
  color?: string;
  tasks: FlowJourneyTask[];
}

export interface FlowJourneyDiagram {
  title?: string;
  sections: FlowJourneySection[];
}

export interface FlowPacketField {
  id: string;
  startBit: number;
  endBit: number;
  label: string;
  color?: string;
}

export interface FlowPacketDiagram {
  title?: string;
  bitsPerRow?: number;
  fields: FlowPacketField[];
}

export interface FlowQuadrantPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  color?: string;
  radius?: number;
}

export interface FlowQuadrantDiagram {
  title?: string;
  xAxis?: [string, string];
  yAxis?: [string, string];
  quadrants: [string, string, string, string];
  points: FlowQuadrantPoint[];
}

export interface FlowTimingChange {
  time: number;
  state: string;
  note?: string;
}

export interface FlowTimingLifeline {
  id: string;
  label: string;
  states: string[];
  changes: FlowTimingChange[];
  color?: string;
}

export interface FlowTimingConstraint {
  id: string;
  lifelineId: string;
  startTime: number;
  endTime: number;
  label: string;
}

export interface FlowTimingMessage {
  id: string;
  from: string;
  fromTime: number;
  to: string;
  toTime: number;
  label?: string;
}

export interface FlowTimingDiagram {
  title?: string;
  unit?: string;
  minTime?: number;
  maxTime?: number;
  lifelines: FlowTimingLifeline[];
  constraints?: FlowTimingConstraint[];
  messages?: FlowTimingMessage[];
}

export interface FlowGraphConfig {
  schemaVersion: 1;
  id?: string;
  title?: string;
  direction?: FlowLayoutDirection;
  layoutMode?: FlowLayoutMode;
  diagramKind?: string;
  metadata?: Record<string, unknown>;
  viewport?: { x: number; y: number; zoom: number };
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
}

export interface FlowValidationIssue {
  path: string;
  code: string;
  message: string;
}

export type FlowJsonImportPreviewResult =
  | { ok: true; config: FlowGraphConfig }
  | { ok: false; error: string; issues: FlowValidationIssue[] };

export interface FlowValidationResult {
  valid: boolean;
  issues: FlowValidationIssue[];
}

export interface FlowPortCompatibilityResult {
  compatible: boolean;
  reason?: string;
}

export interface FlowPoint {
  x: number;
  y: number;
}

export interface FlowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FlowPortAnchor {
  nodeId: string;
  portId?: string;
  side: FlowPortSide;
  x: number;
  y: number;
}

export interface FlowRoutedEdge {
  edgeId: string;
  routing: FlowEdgeRouting;
  source: FlowPortAnchor;
  target: FlowPortAnchor;
  points: FlowPoint[];
  svgPath: string;
  labelPosition: FlowPoint;
  sourceLabelPosition?: FlowPoint;
  targetLabelPosition?: FlowPoint;
}

export interface FlowAutoLayoutOptions {
  direction?: FlowLayoutDirection;
  layoutMode?: FlowLayoutMode;
  rankGap?: number;
  nodeGap?: number;
  originX?: number;
  originY?: number;
  defaultWidth?: number;
  defaultHeight?: number;
  sweeps?: number;
  respectGroups?: boolean;
  respectLocks?: boolean;
  groupGap?: number;
}

export interface FlowGroupBounds {
  groupId: string;
  label: string;
  variant?: 'default' | 'package' | 'composite';
  parentGroupId?: string;
  collapsed?: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  nodeIds: string[];
}

export interface FlowAutoLayoutResult {
  nodes: FlowNode[];
  layers: string[][];
  reversedEdgeIds: string[];
  bounds: FlowRect;
  groupBounds: FlowGroupBounds[];
}
