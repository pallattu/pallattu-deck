import type { FlowDiagramKind } from './dsl-parser.js';
import type {
  FlowClassMember,
  FlowEdge,
  FlowEdgeLineStyle,
  FlowEdgeMarker,
  FlowEdgeRouting,
  FlowEntityField,
  FlowGraphConfig,
  FlowLayoutDirection,
  FlowNode,
  FlowNodeIcon,
  FlowNodeShape,
  FlowObjectSlot,
  FlowPoint,
} from './types.js';
import type { FlowMessages, FlowOptions, FlowTextDirection, FlowTheme } from './ui-types.js';

export type FlowPaletteCategory = 'shapes' | 'modeling' | 'icons';

export interface FlowPaletteItem {
  id: string;
  label: string;
  category: FlowPaletteCategory;
  defaultLabel: string;
  idPrefix: string;
  shape?: FlowNodeShape;
  icon?: FlowNodeIcon;
  color?: string;
  stereotype?: string;
  type?: string;
  fields?: FlowEntityField[];
  attributes?: FlowClassMember[];
  methods?: FlowClassMember[];
  slots?: FlowObjectSlot[];
}

export interface FlowCardinalityPreset {
  id: string;
  label: string;
  markerStart: FlowEdgeMarker;
  markerEnd: FlowEdgeMarker;
  lineStyle: FlowEdgeLineStyle;
  sourceLabel?: string;
  targetLabel?: string;
}

export interface FlowDslSyncError {
  message: string;
  line?: number;
  column?: number;
  code?: string;
}

export interface FlowDslSyncState {
  text: string;
  kind: FlowDiagramKind;
  error: FlowDslSyncError | null;
  lastValidConfig: FlowGraphConfig;
}

export interface FlowEditorDslParseResult {
  kind: FlowDiagramKind;
  config: FlowGraphConfig;
  warnings?: string[];
}

export interface FlowEditorDslAdapter {
  parse: (source: string, options?: { autoLayout?: boolean; defaultDirection?: FlowLayoutDirection; defaultRouting?: FlowEdgeRouting }) => FlowEditorDslParseResult;
  serialize: (config: FlowGraphConfig, options?: { kind?: FlowDiagramKind; includeHeader?: boolean }) => string;
}

export interface FlowEditorMessages {
  editorLabel: string;
  paletteLabel: string;
  inspectorLabel: string;
  dslLabel: string;
  togglePalette: string;
  toggleInspector: string;
  toggleDsl: string;
  undo: string;
  redo: string;
  exportSvg: string;
  autoLayout: string;
  fitView: string;
  applyDsl: string;
  resetDsl: string;
  dslSynced: string;
  dslErrorBadge: string;
  dslApplied: string;
  dslReset: string;
  noSelectionHint: string;
  multiSelectionSummary: string;
  deleteSelection: string;
  insertedPaletteNode: string;
  paletteDisabledSpecialized: string;
  lockedNodeHint: string;
  paletteCategoryShapes: string;
  paletteCategoryModeling: string;
  paletteCategoryIcons: string;
  paletteInsertItem: string;
  inspectorDirection: string;
  inspectorSnapToGrid: string;
  inspectorLockNode: string;
  inspectorLabelField: string;
  inspectorSubtitleField: string;
  inspectorSubtitlePlaceholder: string;
  inspectorX: string;
  inspectorY: string;
  inspectorMoveNode: string;
  inspectorMoveLeft: string;
  inspectorMoveUp: string;
  inspectorMoveDown: string;
  inspectorMoveRight: string;
  inspectorShape: string;
  inspectorIcon: string;
  inspectorIconNone: string;
  inspectorAccentColor: string;
  inspectorCustomColor: string;
  inspectorStereotype: string;
  inspectorStereotypePlaceholder: string;
  inspectorConnectionLabel: string;
  inspectorConnectionPlaceholder: string;
  inspectorCardinality: string;
  inspectorCustomMarkers: string;
  inspectorSourceMarker: string;
  inspectorTargetMarker: string;
  inspectorSourceMultiplicity: string;
  inspectorTargetMultiplicity: string;
  inspectorLineStyle: string;
  inspectorRouting: string;
  dslErrorLocation: string;
  dslErrorLocationWithColumn: string;
  exportJson: string;
  importJson: string;
  saveDocument: string;
  dirtyBadge: string;
  savedBadge: string;
  importedDocument: string;
  savedDocumentNotice: string;
  importFailed: string;
  saveFailed: string;
  inspectorPortsHeading: string;
  inspectorAddPort: string;
  inspectorRemovePort: string;
  inspectorPortLabel: string;
  inspectorPortDirection: string;
  inspectorPortSide: string;
  inspectorPortSideAuto: string;
  inspectorPortType: string;
  inspectorPortCapacity: string;
  inspectorEndpointsHeading: string;
  inspectorSourceNode: string;
  inspectorSourcePort: string;
  inspectorTargetNode: string;
  inspectorTargetPort: string;
  inspectorPortNone: string;
  inspectorWidth: string;
  inspectorHeight: string;
  inspectorGroup: string;
  inspectorGroupNone: string;
  inspectorPrevLane: string;
  inspectorNextLane: string;
  inspectorGroupsHeading: string;
  inspectorGroupLabel: string;
  inspectorParentGroup: string;
  inspectorParentNone: string;
  inspectorCollapseGroup: string;
  inspectorExpandGroup: string;
  inspectorUngroup: string;
  inspectorGroupSelection: string;
  inspectorDuplicateSelection: string;
  inspectorAlignHeading: string;
  inspectorDistributeHeading: string;
  inspectorMatchSizeHeading: string;
  inspectorBendsHeading: string;
  inspectorBendsCount: string;
  inspectorAddBend: string;
  inspectorResetBends: string;
  inspectorErFieldsHeading: string;
  inspectorAddField: string;
  inspectorClassAttributesHeading: string;
  inspectorClassMethodsHeading: string;
  inspectorAddAttribute: string;
  inspectorAddMethod: string;
  inspectorSeqParticipantsHeading: string;
  inspectorSeqMessagesHeading: string;
  inspectorAddParticipant: string;
  inspectorAddMessage: string;
  inspectorMoveUpAction: string;
  inspectorMoveDownAction: string;
}

export const defaultFlowEditorMessages: FlowEditorMessages = {
  editorLabel: 'Visual flow editor',
  paletteLabel: 'Shape and icon palette',
  inspectorLabel: 'Property inspector',
  dslLabel: 'Diagram DSL editor',
  togglePalette: 'Palette',
  toggleInspector: 'Inspector',
  toggleDsl: 'DSL',
  undo: 'Undo',
  redo: 'Redo',
  exportSvg: 'Export SVG',
  autoLayout: 'Auto layout',
  fitView: 'Fit view',
  applyDsl: 'Apply DSL',
  resetDsl: 'Reset to valid',
  dslSynced: 'Synced',
  dslErrorBadge: 'Parse error',
  dslApplied: 'Applied DSL edits to canvas',
  dslReset: 'Restored DSL to last valid diagram',
  noSelectionHint: 'Select a node or connection to edit its properties, or insert a node from the palette.',
  multiSelectionSummary: '{nodes} nodes and {edges} connections selected.',
  deleteSelection: 'Delete selection',
  insertedPaletteNode: 'Inserted {label}',
  paletteDisabledSpecialized: 'Shape insertion is unavailable for {kind} diagrams. Edit this diagram in the DSL pane.',
  lockedNodeHint: 'Locked: unlock to edit properties, move, delete, or auto-layout.',
  paletteCategoryShapes: 'Shapes',
  paletteCategoryModeling: 'Modeling',
  paletteCategoryIcons: 'Icons',
  paletteInsertItem: 'Insert {label}',
  inspectorDirection: 'Direction',
  inspectorSnapToGrid: 'Snap nodes to grid',
  inspectorLockNode: 'Lock node position and properties',
  inspectorLabelField: 'Label',
  inspectorSubtitleField: 'Subtitle',
  inspectorSubtitlePlaceholder: 'Optional subtitle',
  inspectorX: 'X',
  inspectorY: 'Y',
  inspectorMoveNode: 'Move node',
  inspectorMoveLeft: 'Left',
  inspectorMoveUp: 'Up',
  inspectorMoveDown: 'Down',
  inspectorMoveRight: 'Right',
  inspectorShape: 'Shape',
  inspectorIcon: 'Icon',
  inspectorIconNone: 'None',
  inspectorAccentColor: 'Accent color',
  inspectorCustomColor: 'Custom hex / CSS color',
  inspectorStereotype: 'Stereotype',
  inspectorStereotypePlaceholder: 'e.g. service, interface',
  inspectorConnectionLabel: 'Connection label',
  inspectorConnectionPlaceholder: 'Optional label',
  inspectorCardinality: 'Relationship / Cardinality',
  inspectorCustomMarkers: 'Custom markers',
  inspectorSourceMarker: 'Source marker',
  inspectorTargetMarker: 'Target marker',
  inspectorSourceMultiplicity: 'Source multiplicity',
  inspectorTargetMultiplicity: 'Target multiplicity',
  inspectorLineStyle: 'Line style',
  inspectorRouting: 'Routing',
  dslErrorLocation: 'Line {line}: ',
  dslErrorLocationWithColumn: 'Line {line}:{column}: ',
  exportJson: 'Export JSON',
  importJson: 'Import JSON',
  saveDocument: 'Save',
  dirtyBadge: 'Unsaved',
  savedBadge: 'Saved',
  importedDocument: 'Imported JSON diagram',
  savedDocumentNotice: 'Saved diagram document',
  importFailed: 'Import failed: {reason}',
  saveFailed: 'Save failed: {reason}',
  inspectorPortsHeading: 'Ports',
  inspectorAddPort: 'Add port',
  inspectorRemovePort: 'Remove',
  inspectorPortLabel: 'Port label',
  inspectorPortDirection: 'Port direction',
  inspectorPortSide: 'Port side',
  inspectorPortSideAuto: 'Auto',
  inspectorPortType: 'Data type',
  inspectorPortCapacity: 'Max connections',
  inspectorEndpointsHeading: 'Connection endpoints',
  inspectorSourceNode: 'Source node',
  inspectorSourcePort: 'Source port',
  inspectorTargetNode: 'Target node',
  inspectorTargetPort: 'Target port',
  inspectorPortNone: 'Any / Default',
  inspectorWidth: 'Width',
  inspectorHeight: 'Height',
  inspectorGroup: 'Group / Lane',
  inspectorGroupNone: 'None',
  inspectorPrevLane: 'Prev lane',
  inspectorNextLane: 'Next lane',
  inspectorGroupsHeading: 'Groups & swimlanes',
  inspectorGroupLabel: 'Group name',
  inspectorParentGroup: 'Parent group',
  inspectorParentNone: 'Top level',
  inspectorCollapseGroup: 'Collapse',
  inspectorExpandGroup: 'Expand',
  inspectorUngroup: 'Ungroup',
  inspectorGroupSelection: 'Group selection',
  inspectorDuplicateSelection: 'Duplicate',
  inspectorAlignHeading: 'Align selection',
  inspectorDistributeHeading: 'Distribute spacing',
  inspectorMatchSizeHeading: 'Match size',
  inspectorBendsHeading: 'Bends & routing waypoints',
  inspectorBendsCount: '{count} manual bends',
  inspectorAddBend: 'Add bend',
  inspectorResetBends: 'Reset bends',
  inspectorErFieldsHeading: 'Entity fields & keys',
  inspectorAddField: 'Add field',
  inspectorClassAttributesHeading: 'Class attributes',
  inspectorClassMethodsHeading: 'Class methods',
  inspectorAddAttribute: 'Add attribute',
  inspectorAddMethod: 'Add method',
  inspectorSeqParticipantsHeading: 'Participants',
  inspectorSeqMessagesHeading: 'Messages',
  inspectorAddParticipant: 'Add participant',
  inspectorAddMessage: 'Add message',
  inspectorMoveUpAction: 'Up',
  inspectorMoveDownAction: 'Down',
};

export interface FlowEditorOptions extends Omit<FlowOptions, 'messages' | 'nodes' | 'edges'> {
  nodes?: FlowNode[];
  edges?: FlowEdge[];
  initialDsl?: string;
  dslAdapter?: FlowEditorDslAdapter;
  showPalette?: boolean;
  showInspector?: boolean;
  showDsl?: boolean;
  showEditorToolbar?: boolean;
  dslSyncDebounceMs?: number;
  paletteItems?: readonly FlowPaletteItem[];
  messages?: Partial<FlowMessages>;
  editorMessages?: Partial<FlowEditorMessages>;
  onDslChange?: (state: FlowDslSyncState) => void;
  onDslError?: (error: FlowDslSyncError | null) => void;
  onSave?: (snapshot: FlowGraphConfig, json: string) => void | Promise<void>;
}

export interface FlowEditorAttributes {
  theme?: FlowTheme;
  dir?: FlowTextDirection;
  direction?: FlowLayoutDirection;
  editable?: boolean | string;
  'show-palette'?: boolean | string;
  'show-inspector'?: boolean | string;
  'show-dsl'?: boolean | string;
}

/** @deprecated Use `FlowEditorOptions` instead. */
export type PallattuFlowEditorOptions = FlowEditorOptions;
/** @deprecated Use `FlowEditorAttributes` instead. */
export type PallattuFlowEditorAttributes = FlowEditorAttributes;

export const DEFAULT_FLOW_PALETTE_ITEMS: readonly FlowPaletteItem[] = [
  { id: 'shape-rect', label: 'Process', category: 'shapes', defaultLabel: 'Process', idPrefix: 'process', shape: 'rect' },
  { id: 'shape-rounded', label: 'Step', category: 'shapes', defaultLabel: 'Step', idPrefix: 'step', shape: 'rounded' },
  { id: 'shape-stadium', label: 'Start / End', category: 'shapes', defaultLabel: 'Start', idPrefix: 'start', shape: 'stadium', color: '#2563eb' },
  { id: 'shape-diamond', label: 'Decision', category: 'shapes', defaultLabel: 'Condition?', idPrefix: 'decision', shape: 'diamond', color: '#d97706' },
  { id: 'shape-cylinder', label: 'Database', category: 'shapes', defaultLabel: 'Database', idPrefix: 'db', shape: 'cylinder', icon: 'db', color: '#0891b2' },
  { id: 'shape-hexagon', label: 'Service', category: 'shapes', defaultLabel: 'Service', idPrefix: 'service', shape: 'hexagon', icon: 'service', color: '#7c3aed' },
  { id: 'shape-circle', label: 'Event', category: 'shapes', defaultLabel: 'Event', idPrefix: 'event', shape: 'circle', icon: 'start', color: '#059669' },

  {
    id: 'model-entity',
    label: 'ER Entity',
    category: 'modeling',
    defaultLabel: 'Entity',
    idPrefix: 'entity',
    shape: 'entity',
    color: '#0891b2',
    fields: [{ name: 'id', type: 'uuid', key: 'PK' }],
  },
  {
    id: 'model-class',
    label: 'UML Class',
    category: 'modeling',
    defaultLabel: 'ServiceClass',
    idPrefix: 'class',
    shape: 'class',
    stereotype: 'service',
    color: '#7c3aed',
    attributes: [{ name: 'id', type: 'string', visibility: '-' }],
    methods: [{ name: 'execute', params: '', type: 'void', visibility: '+' }],
  },
  { id: 'model-package', label: 'Package', category: 'modeling', defaultLabel: 'Package', idPrefix: 'pkg', shape: 'package' },
  {
    id: 'model-object',
    label: 'Object',
    category: 'modeling',
    defaultLabel: 'instance : Type',
    idPrefix: 'obj',
    shape: 'object',
    slots: [{ name: 'status', value: '"ready"' }],
  },

  { id: 'icon-cloud', label: 'Cloud', category: 'icons', defaultLabel: 'Cloud Region', idPrefix: 'cloud', shape: 'rounded', icon: 'cloud', color: '#2563eb' },
  { id: 'icon-gateway', label: 'Gateway', category: 'icons', defaultLabel: 'API Gateway', idPrefix: 'gateway', shape: 'rounded', icon: 'gateway', color: '#2563eb' },
  { id: 'icon-lb', label: 'Load Balancer', category: 'icons', defaultLabel: 'Load Balancer', idPrefix: 'lb', shape: 'rounded', icon: 'lb', color: '#0891b2' },
  { id: 'icon-cache', label: 'Cache', category: 'icons', defaultLabel: 'Cache', idPrefix: 'cache', shape: 'rounded', icon: 'cache', color: '#d97706' },
  { id: 'icon-queue', label: 'Queue', category: 'icons', defaultLabel: 'Message Queue', idPrefix: 'queue', shape: 'rounded', icon: 'queue', color: '#7c3aed' },
  { id: 'icon-function', label: 'Function', category: 'icons', defaultLabel: 'Worker', idPrefix: 'fn', shape: 'rounded', icon: 'function', color: '#059669' },
  { id: 'icon-user', label: 'User', category: 'icons', defaultLabel: 'User', idPrefix: 'user', shape: 'rounded', icon: 'user', color: '#475569' },
  { id: 'icon-component', label: 'Component', category: 'icons', defaultLabel: 'Component', idPrefix: 'comp', shape: 'rounded', icon: 'component', color: '#2563eb' },
];

export const FLOW_CARDINALITY_PRESETS: readonly FlowCardinalityPreset[] = [
  { id: 'arrow', label: 'Standard Arrow (-->)', markerStart: 'none', markerEnd: 'arrow', lineStyle: 'solid' },
  { id: 'one-to-one', label: 'ER 1 : 1 (||--||)', markerStart: 'one', markerEnd: 'one', lineStyle: 'solid', sourceLabel: '1', targetLabel: '1' },
  { id: 'one-to-many', label: 'ER 1 : 1..* (||--|{)', markerStart: 'one', markerEnd: 'many', lineStyle: 'solid', sourceLabel: '1', targetLabel: '1..*' },
  { id: 'one-to-zero-or-many', label: 'ER 1 : 0..* (||--o{)', markerStart: 'one', markerEnd: 'zeroOrMany', lineStyle: 'solid', sourceLabel: '1', targetLabel: '0..*' },
  { id: 'zero-or-one-to-many', label: 'ER 0..1 : 1..* (|o--|{)', markerStart: 'zeroOrOne', markerEnd: 'many', lineStyle: 'solid', sourceLabel: '0..1', targetLabel: '1..*' },
  { id: 'many-to-many', label: 'ER 1..* : 1..* (}|--|{)', markerStart: 'many', markerEnd: 'many', lineStyle: 'solid', sourceLabel: '1..*', targetLabel: '1..*' },
  { id: 'inheritance', label: 'UML Inheritance (--|>)', markerStart: 'none', markerEnd: 'openTriangle', lineStyle: 'solid' },
  { id: 'composition', label: 'UML Composition (*--)', markerStart: 'diamond', markerEnd: 'none', lineStyle: 'solid', sourceLabel: '1', targetLabel: '1..*' },
  { id: 'aggregation', label: 'UML Aggregation (o--)', markerStart: 'openDiamond', markerEnd: 'none', lineStyle: 'solid', sourceLabel: '0..1', targetLabel: '0..*' },
];

export const FLOW_EDITOR_COLOR_SWATCHES: readonly { label: string; value: string }[] = [
  { label: 'Default', value: '' },
  { label: 'Blue', value: '#2563eb' },
  { label: 'Teal', value: '#0891b2' },
  { label: 'Green', value: '#059669' },
  { label: 'Amber', value: '#d97706' },
  { label: 'Red', value: '#dc2626' },
  { label: 'Violet', value: '#7c3aed' },
  { label: 'Slate', value: '#475569' },
];

export const FLOW_EDITOR_NODE_SHAPES: readonly { value: FlowNodeShape; label: string }[] = [
  { value: 'rounded', label: 'Rounded' },
  { value: 'rect', label: 'Rectangle' },
  { value: 'stadium', label: 'Stadium' },
  { value: 'diamond', label: 'Diamond' },
  { value: 'cylinder', label: 'Cylinder (DB)' },
  { value: 'hexagon', label: 'Hexagon' },
  { value: 'circle', label: 'Circle' },
  { value: 'entity', label: 'ER Entity' },
  { value: 'class', label: 'UML Class' },
  { value: 'object', label: 'UML Object' },
  { value: 'package', label: 'UML Package' },
  { value: 'interactionFrame', label: 'Interaction Frame' },
  { value: 'sendSignal', label: 'Send Signal' },
  { value: 'acceptEvent', label: 'Accept Event' },
  { value: 'syncBar', label: 'Sync Bar' },
];

export const FLOW_EDITOR_EDGE_MARKERS: readonly { value: FlowEdgeMarker; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'arrow', label: 'Arrow' },
  { value: 'openArrow', label: 'Open Arrow' },
  { value: 'openTriangle', label: 'Open Triangle' },
  { value: 'filledTriangle', label: 'Filled Triangle' },
  { value: 'diamond', label: 'Diamond (Composition)' },
  { value: 'openDiamond', label: 'Open Diamond (Aggregation)' },
  { value: 'circle', label: 'Circle' },
  { value: 'lollipop', label: 'Lollipop (Provides)' },
  { value: 'socket', label: 'Socket (Requires)' },
  { value: 'one', label: 'One (||)' },
  { value: 'zeroOrOne', label: 'Zero or One (|o)' },
  { value: 'many', label: 'Many (|{)' },
  { value: 'zeroOrMany', label: 'Zero or Many (o{)' },
];

function snapValue(value: number, gridSize: number): number {
  const step = Math.max(4, gridSize);
  return Math.round(value / step) * step;
}

/**
 * Creates a new FlowNode from a palette item with a unique DSL-friendly ID and collision-nudged coordinates.
 */
export function createNodeFromPaletteItem(
  item: FlowPaletteItem,
  existingNodes: readonly FlowNode[],
  position: FlowPoint,
  gridSize = 16,
  snapToGrid = true
): FlowNode {
  const prefix = item.idPrefix.replace(/[^a-zA-Z0-9_]/g, '_') || 'node';
  const existingIds = new Set(existingNodes.map((n) => n.id));
  let counter = existingNodes.length + 1;
  let id = `${prefix}_${counter}`;
  while (existingIds.has(id)) {
    counter += 1;
    id = `${prefix}_${counter}`;
  }

  const place = (value: number): number => (snapToGrid ? snapValue(value, gridSize) : Math.round(value));
  let x = place(position.x);
  let y = place(position.y);
  let attempts = 0;
  while (
    attempts < 20 &&
    existingNodes.some((n) => Math.abs(n.x - x) < 12 && Math.abs(n.y - y) < 12)
  ) {
    x = place(x + 24);
    y = place(y + 24);
    attempts += 1;
  }

  const node: FlowNode = {
    id,
    label: item.defaultLabel,
    x,
    y,
    shape: item.shape ?? 'rounded',
    ports: [
      { id: 'in', direction: 'in' },
      { id: 'out', direction: 'out' },
    ],
    ...(item.type ? { type: item.type } : {}),
    ...(item.icon ? { icon: item.icon } : {}),
    ...(item.color ? { color: item.color } : {}),
    ...(item.stereotype ? { stereotype: item.stereotype } : {}),
    ...(item.fields ? { fields: item.fields.map((f) => ({ ...f })) } : {}),
    ...(item.attributes ? { attributes: item.attributes.map((a) => ({ ...a })) } : {}),
    ...(item.methods ? { methods: item.methods.map((m) => ({ ...m })) } : {}),
    ...(item.slots ? { slots: item.slots.map((s) => ({ ...s })) } : {}),
  };

  return node;
}

function cloneDataValue(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (value instanceof Date) return new Date(value.getTime());
  if (Array.isArray(value)) return value.map((item) => cloneDataValue(item));
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    out[key] = cloneDataValue((value as Record<string, unknown>)[key]);
  }
  return out;
}

function cloneNodeData(data: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!data) return undefined;
  return cloneDataValue(data) as Record<string, unknown>;
}

/**
 * Merges a parsed DSL graph with previous visual coordinates, colors, icons, and stereotypes
 * so text edits preserve manual layout and styling that the text syntax omits.
 * Nodes with `locked: true` retain their lock flag and pinned `(x, y)` coordinates across
 * DSL edits and direction changes, while explicit DSL label/topology changes still apply.
 */
export function mergeParsedDslWithVisualState(
  parsedConfig: FlowGraphConfig,
  previousConfig: FlowGraphConfig
): FlowGraphConfig {
  const prevNodes = new Map(previousConfig.nodes.map((n) => [n.id, n]));
  const prevGroups = new Map((previousConfig.groups ?? []).map((g) => [g.id, g]));
  const usedEdgeIds = new Set<string>();
  const prevEdgesByPair = new Map<string, FlowEdge[]>();
  for (const prevEdge of previousConfig.edges) {
    const key = `${prevEdge.sourceNodeId}->${prevEdge.targetNodeId}`;
    const bucket = prevEdgesByPair.get(key) ?? [];
    bucket.push(prevEdge);
    prevEdgesByPair.set(key, bucket);
  }

  const mergedNodes: FlowNode[] = parsedConfig.nodes.map((node) => {
    const prev = prevNodes.get(node.id);
    if (!prev) return { ...node };
    const preservedData = node.data === undefined ? cloneNodeData(prev.data) : undefined;
    return {
      ...node,
      x: Number.isFinite(prev.x) ? prev.x : node.x,
      y: Number.isFinite(prev.y) ? prev.y : node.y,
      ...(prev.width !== undefined && node.width === undefined ? { width: prev.width } : {}),
      ...(prev.height !== undefined && node.height === undefined ? { height: prev.height } : {}),
      ...(prev.color && !node.color ? { color: prev.color } : {}),
      ...(prev.icon && !node.icon ? { icon: prev.icon } : {}),
      ...(prev.stereotype && !node.stereotype ? { stereotype: prev.stereotype } : {}),
      ...(prev.subtitle && !node.subtitle ? { subtitle: prev.subtitle } : {}),
      ...(prev.ports && !node.ports ? { ports: prev.ports.map((p) => ({ ...p })) } : {}),
      ...(prev.locked !== undefined && node.locked === undefined ? { locked: prev.locked } : {}),
      ...(preservedData !== undefined ? { data: preservedData } : {}),
    };
  });

  // Pass 1: Match parsed edges to previous edges in the same (source, target) bucket and reserve IDs.
  const matchedPrevByIndex = new Array<FlowEdge | undefined>(parsedConfig.edges.length);

  // 1a: Exact port+label or exact label match first so unchanged parallel links claim their own edge.
  for (let i = 0; i < parsedConfig.edges.length; i++) {
    const edge = parsedConfig.edges[i]!;
    const candidates = prevEdgesByPair.get(`${edge.sourceNodeId}->${edge.targetNodeId}`) ?? [];
    const exactMatch =
      candidates.find(
        (c) =>
          !usedEdgeIds.has(c.id) &&
          edge.sourcePortId !== undefined &&
          edge.targetPortId !== undefined &&
          c.sourcePortId === edge.sourcePortId &&
          c.targetPortId === edge.targetPortId &&
          (edge.label ?? '') === (c.label ?? '')
      ) ??
      (edge.label !== undefined
        ? candidates.find((c) => !usedEdgeIds.has(c.id) && c.label === edge.label)
        : undefined);
    if (exactMatch) {
      usedEdgeIds.add(exactMatch.id);
      matchedPrevByIndex[i] = exactMatch;
    }
  }

  // 1b: Fallback match by edge style/markers or first remaining candidate in the pair bucket.
  for (let i = 0; i < parsedConfig.edges.length; i++) {
    if (matchedPrevByIndex[i]) continue;
    const edge = parsedConfig.edges[i]!;
    const candidates = prevEdgesByPair.get(`${edge.sourceNodeId}->${edge.targetNodeId}`) ?? [];
    const fallbackMatch =
      candidates.find(
        (c) =>
          !usedEdgeIds.has(c.id) &&
          (c.lineStyle ?? 'solid') === (edge.lineStyle ?? 'solid') &&
          (c.markerStart ?? 'none') === (edge.markerStart ?? 'none') &&
          (c.markerEnd ?? 'arrow') === (edge.markerEnd ?? 'arrow')
      ) ?? candidates.find((c) => !usedEdgeIds.has(c.id));
    if (fallbackMatch) {
      usedEdgeIds.add(fallbackMatch.id);
      matchedPrevByIndex[i] = fallbackMatch;
    }
  }

  // Pass 2: Build merged edges and allocate collision-free IDs for newly added edges.
  let nextEdgeCounter = 1;
  const allocateEdgeId = (preferred: string): string => {
    if (preferred && !usedEdgeIds.has(preferred)) {
      usedEdgeIds.add(preferred);
      return preferred;
    }
    while (usedEdgeIds.has(`e${nextEdgeCounter}`)) {
      nextEdgeCounter += 1;
    }
    const id = `e${nextEdgeCounter}`;
    usedEdgeIds.add(id);
    nextEdgeCounter += 1;
    return id;
  };

  const mergedEdges: FlowEdge[] = parsedConfig.edges.map((edge, idx) => {
    const match = matchedPrevByIndex[idx];
    if (match) {
      const preservedData = edge.data === undefined ? cloneNodeData(match.data) : undefined;
      return {
        ...edge,
        id: match.id,
        ...(match.sourcePortId && !edge.sourcePortId ? { sourcePortId: match.sourcePortId } : {}),
        ...(match.targetPortId && !edge.targetPortId ? { targetPortId: match.targetPortId } : {}),
        ...(match.routing && !edge.routing ? { routing: match.routing } : {}),
        ...(match.animated !== undefined && edge.animated === undefined ? { animated: match.animated } : {}),
        ...(match.sourceLabel && !edge.sourceLabel ? { sourceLabel: match.sourceLabel } : {}),
        ...(match.targetLabel && !edge.targetLabel ? { targetLabel: match.targetLabel } : {}),
        ...(preservedData !== undefined ? { data: preservedData } : {}),
      };
    }
    return {
      ...edge,
      id: allocateEdgeId(edge.id),
    };
  });

  const mergedGroups = parsedConfig.groups?.map((g) => {
    const prev = prevGroups.get(g.id);
    if (!prev) return { ...g };
    return {
      ...g,
      ...(prev.color && !g.color ? { color: prev.color } : {}),
    };
  });

  return {
    ...parsedConfig,
    nodes: mergedNodes,
    edges: mergedEdges,
    ...(mergedGroups ? { groups: mergedGroups } : {}),
  };
}

/**
 * Resolves the matching cardinality preset id for an edge, or 'custom' when markers do not match a preset.
 */
export function detectCardinalityPresetId(edge: FlowEdge): string {
  const start = edge.markerStart ?? 'none';
  const end = edge.markerEnd ?? 'arrow';
  const lineStyle = edge.lineStyle ?? 'solid';
  for (const preset of FLOW_CARDINALITY_PRESETS) {
    if (
      preset.markerStart === start &&
      preset.markerEnd === end &&
      preset.lineStyle === lineStyle
    ) {
      return preset.id;
    }
  }
  return 'custom';
}

/**
 * Extracts structured line/column/code metadata from a DSL parse error.
 */
export function extractDslError(err: unknown): FlowDslSyncError {
  if (err && typeof err === 'object') {
    const rec = err as { message?: unknown; line?: unknown; column?: unknown; code?: unknown };
    return {
      message: typeof rec.message === 'string' && rec.message ? rec.message : 'Invalid DSL syntax.',
      ...(typeof rec.line === 'number' ? { line: rec.line } : {}),
      ...(typeof rec.column === 'number' ? { column: rec.column } : {}),
      ...(typeof rec.code === 'string' ? { code: rec.code } : {}),
    };
  }
  return { message: typeof err === 'string' ? err : 'Invalid DSL syntax.' };
}
