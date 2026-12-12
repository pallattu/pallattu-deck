import type { DslErrorFactory } from './dsl-sequence.js';
import type {
  FlowEdge,
  FlowGraphConfig,
  FlowGroup,
  FlowLayoutDirection,
  FlowLayoutMode,
  FlowNode,
  FlowNodeShape,
} from './types.js';

export interface ActivityDslParseHelpers {
  stripComment: (line: string) => string;
  unquote: (raw: string) => string;
  createError: DslErrorFactory;
}

export interface ActivityParseResult {
  title?: string;
  direction: FlowLayoutDirection;
  layoutMode?: FlowLayoutMode;
  nodes: FlowNode[];
  edges: FlowEdge[];
  groups: FlowGroup[];
}

export type ActivityElementKind =
  | 'initial'
  | 'final'
  | 'activity_final'
  | 'flow_final'
  | 'action'
  | 'decision'
  | 'merge'
  | 'fork'
  | 'join'
  | 'send_signal'
  | 'accept_event'
  | 'object_node';

export const ACTIVITY_NODE_TYPES = new Set<string>([
  'activity_initial',
  'activity_final',
  'activity_flow_final',
  'activity_action',
  'activity_decision',
  'activity_merge',
  'activity_fork',
  'activity_join',
  'activity_send_signal',
  'activity_accept_event',
  'activity_object',
]);

interface ActivityElementSpec {
  nodeType: string;
  dslKeyword: ActivityElementKind;
  shape: FlowNodeShape;
  defaultLabel: string;
  width: number;
  height: number;
  horizontalWidth?: number;
  horizontalHeight?: number;
  color: string;
}

const ACTIVITY_ELEMENT_SPECS: Record<ActivityElementKind, ActivityElementSpec> = {
  initial: {
    nodeType: 'activity_initial',
    dslKeyword: 'initial',
    shape: 'circle',
    defaultLabel: 'Initial',
    width: 40,
    height: 40,
    color: '#0f172a',
  },
  final: {
    nodeType: 'activity_final',
    dslKeyword: 'final',
    shape: 'circle',
    defaultLabel: 'Activity Final',
    width: 44,
    height: 44,
    color: '#0f172a',
  },
  activity_final: {
    nodeType: 'activity_final',
    dslKeyword: 'final',
    shape: 'circle',
    defaultLabel: 'Activity Final',
    width: 44,
    height: 44,
    color: '#0f172a',
  },
  flow_final: {
    nodeType: 'activity_flow_final',
    dslKeyword: 'flow_final',
    shape: 'circle',
    defaultLabel: 'Flow Final',
    width: 44,
    height: 44,
    color: '#64748b',
  },
  action: {
    nodeType: 'activity_action',
    dslKeyword: 'action',
    shape: 'rounded',
    defaultLabel: 'Action',
    width: 196,
    height: 64,
    color: '#2563eb',
  },
  decision: {
    nodeType: 'activity_decision',
    dslKeyword: 'decision',
    shape: 'diamond',
    defaultLabel: 'Decision',
    width: 132,
    height: 80,
    color: '#d97706',
  },
  merge: {
    nodeType: 'activity_merge',
    dslKeyword: 'merge',
    shape: 'diamond',
    defaultLabel: 'Merge',
    width: 96,
    height: 64,
    color: '#d97706',
  },
  fork: {
    nodeType: 'activity_fork',
    dslKeyword: 'fork',
    shape: 'syncBar',
    defaultLabel: 'Fork',
    width: 160,
    height: 14,
    horizontalWidth: 16,
    horizontalHeight: 120,
    color: '#0f172a',
  },
  join: {
    nodeType: 'activity_join',
    dslKeyword: 'join',
    shape: 'syncBar',
    defaultLabel: 'Join',
    width: 160,
    height: 14,
    horizontalWidth: 16,
    horizontalHeight: 120,
    color: '#0f172a',
  },
  send_signal: {
    nodeType: 'activity_send_signal',
    dslKeyword: 'send_signal',
    shape: 'sendSignal',
    defaultLabel: 'Send Signal',
    width: 204,
    height: 64,
    color: '#7c3aed',
  },
  accept_event: {
    nodeType: 'activity_accept_event',
    dslKeyword: 'accept_event',
    shape: 'acceptEvent',
    defaultLabel: 'Accept Event',
    width: 204,
    height: 64,
    color: '#0d9488',
  },
  object_node: {
    nodeType: 'activity_object',
    dslKeyword: 'object_node',
    shape: 'rect',
    defaultLabel: 'Object',
    width: 184,
    height: 64,
    color: '#0284c7',
  },
};

const NODE_TYPE_TO_KEYWORD = new Map<string, ActivityElementKind>(
  Object.values(ACTIVITY_ELEMENT_SPECS).map((spec) => [spec.nodeType, spec.dslKeyword])
);

const PARTITION_PALETTE = ['#2563eb', '#0d9488', '#7c3aed', '#d97706', '#0284c7'];

function splitCallArgs(
  rawArgs: string,
  lineNum: number,
  unquote: (raw: string) => string,
  createError: DslErrorFactory
): string[] {
  const trimmed = rawArgs.trim();
  if (!trimmed) return [];

  const parts: string[] = [];
  let current = '';
  let quoteChar: '"' | "'" | null = null;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i]!;
    if (quoteChar) {
      if (ch === '\\' && i + 1 < trimmed.length) {
        current += ch + trimmed[i + 1]!;
        i++;
        continue;
      }
      current += ch;
      if (ch === quoteChar) quoteChar = null;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quoteChar = ch;
      current += ch;
      continue;
    }
    if (ch === ',') {
      parts.push(unquote(current.trim()));
      current = '';
      continue;
    }
    current += ch;
  }

  if (quoteChar) {
    throw createError('Unclosed string literal in activity arguments.', lineNum, 1, 'UNCLOSED_STRING');
  }

  parts.push(unquote(current.trim()));
  return parts;
}

function validateActivityId(id: string, lineNum: number, createError: DslErrorFactory): void {
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(id)) {
    throw createError(`Invalid activity identifier "${id}".`, lineNum, 1, 'INVALID_ACTIVITY_ID');
  }
}

export function parseActivityDslLines(
  lines: string[],
  startIndex: number,
  helpers: ActivityDslParseHelpers,
  defaultDirection: FlowLayoutDirection = 'TB'
): ActivityParseResult {
  let title: string | undefined;
  let direction: FlowLayoutDirection = defaultDirection;
  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  const edgeLines: Array<{ edge: FlowEdge; lineNum: number }> = [];
  const groups: FlowGroup[] = [];
  const seenNodeIds = new Set<string>();
  const seenGroupIds = new Set<string>();
  const groupStack: Array<{ id: string; openLine: number }> = [];
  let edgeSeq = 1;

  for (let i = startIndex; i < lines.length; i++) {
    const lineNum = i + 1;
    const stripped = helpers.stripComment(lines[i] ?? '').trim();
    if (!stripped) continue;

    if (stripped === '}') {
      if (groupStack.length === 0) {
        throw helpers.createError(
          'Unexpected closing "}" outside any activity partition.',
          lineNum,
          1,
          'UNEXPECTED_CLOSE'
        );
      }
      groupStack.pop();
      continue;
    }

    const titleMatch = /^title\s+(.+)$/i.exec(stripped);
    if (titleMatch) {
      const value = helpers.unquote(titleMatch[1]!.trim());
      if (!value) {
        throw helpers.createError('Activity diagram title cannot be empty.', lineNum, 1, 'INVALID_ACTIVITY_TITLE');
      }
      title = value;
      continue;
    }

    const dirMatch = /^direction\s+(LR|RL|TB|BT|TD)$/i.exec(stripped);
    if (dirMatch) {
      const rawDir = dirMatch[1]!.toUpperCase();
      direction = (rawDir === 'TD' ? 'TB' : rawDir) as FlowLayoutDirection;
      continue;
    }

    const partitionMatch = /^(partition|lane)\s*\((.*)\)\s*\{$/i.exec(stripped);
    if (partitionMatch) {
      const args = splitCallArgs(partitionMatch[2]!, lineNum, helpers.unquote, helpers.createError);
      const id = args[0]?.trim() ?? '';
      if (!id) {
        throw helpers.createError(`${partitionMatch[1]}() requires a partition id.`, lineNum, 1, 'MISSING_ACTIVITY_ARG');
      }
      validateActivityId(id, lineNum, helpers.createError);
      if (seenGroupIds.has(id)) {
        throw helpers.createError(`Duplicate activity partition id "${id}".`, lineNum, 1, 'DUPLICATE_ACTIVITY_ID');
      }
      seenGroupIds.add(id);
      groups.push({
        id,
        label: args[1] ?? id,
        color: PARTITION_PALETTE[groups.length % PARTITION_PALETTE.length],
        padding: 28,
      });
      groupStack.push({ id, openLine: lineNum });
      continue;
    }

    // Inline arrow form: src -->|label| dst or src -.->|label| dst or src --> dst : label
    const inlineArrowMatch =
      /^([A-Za-z_][A-Za-z0-9_-]*)\s*(-\.->|-->)(?:\|([^|]+)\|)?\s*([A-Za-z_][A-Za-z0-9_-]*)(?:\s*:\s*(.+))?$/.exec(
        stripped
      );
    if (inlineArrowMatch) {
      const from = inlineArrowMatch[1]!;
      const op = inlineArrowMatch[2]!;
      const pipeLabel = inlineArrowMatch[3] ? helpers.unquote(inlineArrowMatch[3].trim()) : undefined;
      const to = inlineArrowMatch[4]!;
      const colonLabel = inlineArrowMatch[5] ? helpers.unquote(inlineArrowMatch[5].trim()) : undefined;
      const label = pipeLabel ?? colonLabel;
      const isObjectFlow = op === '-.->';
      const edge: FlowEdge = {
        id: `act_e${edgeSeq++}`,
        sourceNodeId: from,
        targetNodeId: to,
        ...(label ? { label } : {}),
        routing: 'orthogonal',
        lineStyle: isObjectFlow ? 'dashed' : 'solid',
        markerEnd: isObjectFlow ? 'openArrow' : 'arrow',
        ...(isObjectFlow ? { data: { kind: 'object_flow' } } : {}),
      };
      edges.push(edge);
      edgeLines.push({ edge, lineNum });
      continue;
    }

    const callMatch = /^([A-Za-z_][A-Za-z0-9_]*)\s*\((.*)\)$/.exec(stripped);
    if (!callMatch) {
      throw helpers.createError(`Unrecognized activity statement "${stripped}".`, lineNum, 1, 'SYNTAX_ERROR');
    }

    const fnName = callMatch[1]!.toLowerCase();
    const args = splitCallArgs(callMatch[2]!, lineNum, helpers.unquote, helpers.createError);

    if (fnName in ACTIVITY_ELEMENT_SPECS) {
      const kind = fnName as ActivityElementKind;
      const spec = ACTIVITY_ELEMENT_SPECS[kind];
      const id = args[0]?.trim() ?? '';
      if (!id) {
        throw helpers.createError(`${fnName}() requires an element id.`, lineNum, 1, 'MISSING_ACTIVITY_ARG');
      }
      validateActivityId(id, lineNum, helpers.createError);
      if (seenNodeIds.has(id)) {
        throw helpers.createError(`Duplicate activity element id "${id}".`, lineNum, 1, 'DUPLICATE_ACTIVITY_ID');
      }
      seenNodeIds.add(id);

      const label = args[1]?.trim() ? args[1] : spec.defaultLabel;
      const subtitle = args[2] || undefined;
      const isHorizontal = direction === 'LR' || direction === 'RL';
      const width = isHorizontal && spec.horizontalWidth ? spec.horizontalWidth : spec.width;
      const height = isHorizontal && spec.horizontalHeight ? spec.horizontalHeight : spec.height;
      const activeGroup = groupStack[groupStack.length - 1];

      nodes.push({
        id,
        label,
        ...(subtitle ? { subtitle } : {}),
        type: spec.nodeType,
        shape: spec.shape,
        color: spec.color,
        x: 0,
        y: 0,
        width,
        height,
        ...(activeGroup ? { groupId: activeGroup.id } : {}),
      });
      continue;
    }

    if (fnName === 'flow' || fnName === 'object_flow') {
      const from = args[0]?.trim() ?? '';
      const to = args[1]?.trim() ?? '';
      if (!from || !to) {
        throw helpers.createError(`${fnName}() requires source and target ids.`, lineNum, 1, 'MISSING_ACTIVITY_ARG');
      }
      validateActivityId(from, lineNum, helpers.createError);
      validateActivityId(to, lineNum, helpers.createError);
      const label = args[2] || undefined;
      const isObjectFlow = fnName === 'object_flow';
      const edge: FlowEdge = {
        id: `act_e${edgeSeq++}`,
        sourceNodeId: from,
        targetNodeId: to,
        ...(label ? { label } : {}),
        routing: 'orthogonal',
        lineStyle: isObjectFlow ? 'dashed' : 'solid',
        markerEnd: isObjectFlow ? 'openArrow' : 'arrow',
        ...(isObjectFlow ? { data: { kind: 'object_flow' } } : {}),
      };
      edges.push(edge);
      edgeLines.push({ edge, lineNum });
      continue;
    }

    throw helpers.createError(`Unsupported activity directive "${callMatch[1]!}".`, lineNum, 1, 'UNKNOWN_ACTIVITY_DIRECTIVE');
  }

  if (groupStack.length > 0) {
    const unclosed = groupStack[groupStack.length - 1]!;
    throw helpers.createError(
      `Unclosed activity partition "${unclosed.id}".`,
      unclosed.openLine,
      1,
      'UNCLOSED_BLOCK'
    );
  }

  for (const { edge, lineNum } of edgeLines) {
    if (!seenNodeIds.has(edge.sourceNodeId)) {
      throw helpers.createError(
        `Edge "${edge.id}" references unknown source activity node "${edge.sourceNodeId}".`,
        lineNum,
        1,
        'UNKNOWN_ACTIVITY_NODE'
      );
    }
    if (!seenNodeIds.has(edge.targetNodeId)) {
      throw helpers.createError(
        `Edge "${edge.id}" references unknown target activity node "${edge.targetNodeId}".`,
        lineNum,
        1,
        'UNKNOWN_ACTIVITY_NODE'
      );
    }
  }

  return {
    ...(title ? { title } : {}),
    direction,
    ...(groups.length > 0 ? { layoutMode: 'swimlane' as const } : {}),
    nodes,
    edges,
    groups,
  };
}

function serializeActivityNode(
  node: FlowNode,
  indent: string,
  formatText: (text: string, forceQuote?: boolean) => string
): string {
  const kw = (node.type && NODE_TYPE_TO_KEYWORD.get(node.type)) ?? 'action';
  const args: string[] = [node.id];
  args.push(formatText(node.label, true));
  if (node.subtitle) args.push(formatText(node.subtitle, true));
  return `${indent}${kw}(${args.join(', ')})`;
}

export function serializeActivityDsl(
  config: FlowGraphConfig,
  includeHeader: boolean,
  formatText: (text: string, forceQuote?: boolean) => string
): string {
  const lines: string[] = [];
  if (includeHeader) lines.push(`activity ${config.direction ?? 'TB'}`);
  if (config.title) lines.push(`title ${formatText(config.title, true)}`);

  const emittedNodeIds = new Set<string>();
  for (const group of config.groups ?? []) {
    lines.push(`partition(${group.id}, ${formatText(group.label, true)}) {`);
    for (const member of config.nodes.filter((n) => n.groupId === group.id)) {
      emittedNodeIds.add(member.id);
      lines.push(serializeActivityNode(member, '  ', formatText));
    }
    lines.push('}');
  }

  for (const node of config.nodes) {
    if (!emittedNodeIds.has(node.id)) {
      lines.push(serializeActivityNode(node, '', formatText));
    }
  }

  for (const edge of config.edges) {
    const isObjectFlow = edge.data?.['kind'] === 'object_flow' || edge.lineStyle === 'dashed';
    const fnName = isObjectFlow ? 'object_flow' : 'flow';
    const args: string[] = [edge.sourceNodeId, edge.targetNodeId];
    if (edge.label) args.push(formatText(edge.label, true));
    lines.push(`${fnName}(${args.join(', ')})`);
  }

  return lines.join('\n');
}
