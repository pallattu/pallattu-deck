import type { DslErrorFactory } from './dsl-sequence.js';
import type {
  FlowEdge,
  FlowGraphConfig,
  FlowGroup,
  FlowLayoutDirection,
  FlowNode,
} from './types.js';

export interface CommunicationDslParseHelpers {
  stripComment: (line: string) => string;
  unquote: (raw: string) => string;
  createError: DslErrorFactory;
}

export interface CommunicationParseResult {
  title?: string;
  direction: FlowLayoutDirection;
  nodes: FlowNode[];
  edges: FlowEdge[];
  groups: FlowGroup[];
}

export const COMM_NODE_TYPES = new Set<string>([
  'uml_comm_object',
  'uml_comm_actor',
  'uml_comm_component',
  'uml_comm_participant',
]);

function splitArgs(raw: string): string[] {
  const args: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (quote) {
      cur += ch;
      if (ch === quote && raw[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === ',') {
      args.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim().length > 0) args.push(cur.trim());
  return args;
}

export function parseCommunicationDslLines(
  lines: string[],
  startIndex: number,
  helpers: CommunicationDslParseHelpers,
  defaultDirection: FlowLayoutDirection = 'LR'
): CommunicationParseResult {
  let title: string | undefined;
  const direction: FlowLayoutDirection = defaultDirection;
  const nodes: FlowNode[] = [];
  const nodeById = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];
  const groups: FlowGroup[] = [];
  const groupIds = new Set<string>();
  const groupStack: string[] = [];
  const usedEdgeIds = new Set<string>();

  const ensureNode = (id: string, kind: 'object' | 'actor' | 'component' | 'participant', label?: string): FlowNode => {
    const existing = nodeById.get(id);
    if (existing) return existing;
    const isHorizontal = direction === 'LR' || direction === 'RL';
    const node: FlowNode = {
      id,
      label: label && label.trim().length > 0 ? label.trim() : id,
      type:
        kind === 'actor'
          ? 'uml_comm_actor'
          : kind === 'component'
            ? 'uml_comm_component'
            : kind === 'participant'
              ? 'uml_comm_participant'
              : 'uml_comm_object',
      shape: kind === 'object' ? 'object' : kind === 'actor' ? 'stadium' : 'rect',
      ...(kind === 'actor' ? { icon: 'actor' } : kind === 'component' ? { icon: 'component' } : {}),
      ...(groupStack.length > 0 ? { groupId: groupStack[groupStack.length - 1] } : {}),
      x: 0,
      y: 0,
      width: kind === 'object' ? 196 : 168,
      height: kind === 'object' ? 68 : 64,
      ports: [
        { id: 'in', direction: 'in', side: isHorizontal ? 'left' : 'top' },
        { id: 'out', direction: 'out', side: isHorizontal ? 'right' : 'bottom' },
      ],
    };
    nodes.push(node);
    nodeById.set(id, node);
    return node;
  };

  const nextEdgeId = (): string => {
    let idx = edges.length + 1;
    while (usedEdgeIds.has(`ce_${idx}`)) idx++;
    const id = `ce_${idx}`;
    usedEdgeIds.add(id);
    return id;
  };

  for (let i = startIndex; i < lines.length; i++) {
    const lineNum = i + 1;
    const stripped = helpers.stripComment(lines[i] ?? '').trim();
    if (!stripped) continue;

    if (stripped === '}') {
      if (groupStack.length === 0) {
        throw helpers.createError('Unexpected closing "}" outside group block.', lineNum, 1, 'SYNTAX_ERROR');
      }
      groupStack.pop();
      continue;
    }

    const titleMatch = /^title\s+(.+)$/i.exec(stripped);
    if (titleMatch) {
      const value = helpers.unquote(titleMatch[1]!.trim());
      if (!value) {
        throw helpers.createError('Communication diagram title cannot be empty.', lineNum, 1, 'SYNTAX_ERROR');
      }
      title = value;
      continue;
    }

    const dirMatch = /^direction\s+(LR|RL|TB|BT|TD)$/i.exec(stripped);
    if (dirMatch) {
      continue;
    }

    // Group container: frame(id, "Label") {  or frame id "Label" {
    const grpMatch = /^(?:frame|boundary|group)\s*\(([^)]+)\)\s*\{$/i.exec(stripped);
    const grpWordMatch = !grpMatch
      ? /^(?:frame|boundary|group)\s+([A-Za-z0-9_.-]+)(?:\s+("[^"]*"|'[^']*'))?\s*\{$/i.exec(stripped)
      : null;
    if (grpMatch || grpWordMatch) {
      let gid = '';
      let glabel = '';
      if (grpMatch) {
        const args = splitArgs(grpMatch[1]!);
        gid = helpers.unquote(args[0] ?? '');
        glabel = args[1] ? helpers.unquote(args[1]) : gid;
      } else if (grpWordMatch) {
        gid = grpWordMatch[1]!;
        glabel = grpWordMatch[2] ? helpers.unquote(grpWordMatch[2]) : gid;
      }
      if (!gid || groupIds.has(gid)) {
        throw helpers.createError(`Invalid or duplicate group id "${gid}".`, lineNum, 1, 'DUPLICATE_ID');
      }
      groupIds.add(gid);
      groups.push({ id: gid, label: glabel || gid });
      groupStack.push(gid);
      continue;
    }

    // Node declarations: object/actor/component/participant
    const callDeclMatch = /^(object|actor|component|participant)\s*\(([^)]+)\)$/i.exec(stripped);
    const wordDeclMatch = !callDeclMatch
      ? /^(object|actor|component|participant)\s+([A-Za-z0-9_.-]+)(?:\s+(?:as\s+)?("[^"]*"|'[^']*'|.+))?$/i.exec(
          stripped
        )
      : null;
    if (callDeclMatch || wordDeclMatch) {
      const kw = (callDeclMatch ? callDeclMatch[1]! : wordDeclMatch![1]!).toLowerCase() as
        | 'object'
        | 'actor'
        | 'component'
        | 'participant';
      let id = '';
      let label: string | undefined;
      if (callDeclMatch) {
        const args = splitArgs(callDeclMatch[2]!);
        id = helpers.unquote(args[0] ?? '');
        label = args[1] ? helpers.unquote(args[1]) : id;
      } else {
        id = wordDeclMatch![2]!;
        label = wordDeclMatch![3] ? helpers.unquote(wordDeclMatch![3].trim()) : id;
      }
      if (!id) {
        throw helpers.createError(`${kw} declaration requires an id.`, lineNum, 1, 'MISSING_ID');
      }
      if (nodeById.has(id)) {
        throw helpers.createError(`Duplicate communication participant "${id}".`, lineNum, 1, 'DUPLICATE_ID');
      }
      ensureNode(id, kw, label);
      continue;
    }

    // Function-style call/return/link
    const fnEdgeMatch = /^(call|return|link)\s*\(([^)]+)\)$/i.exec(stripped);
    if (fnEdgeMatch) {
      const fnName = fnEdgeMatch[1]!.toLowerCase();
      const args = splitArgs(fnEdgeMatch[2]!);
      if (args.length < 2) {
        throw helpers.createError(
          `${fnName}() requires source and target participant ids.`,
          lineNum,
          1,
          'INVALID_EDGE'
        );
      }
      const src = helpers.unquote(args[0]!);
      const dst = helpers.unquote(args[1]!);
      const lbl = args[2] ? helpers.unquote(args[2]) : undefined;
      ensureNode(src, 'object');
      ensureNode(dst, 'object');
      edges.push({
        id: nextEdgeId(),
        sourceNodeId: src,
        targetNodeId: dst,
        lineStyle: fnName === 'return' ? 'dashed' : 'solid',
        markerEnd: fnName === 'link' ? 'none' : 'openArrow',
        ...(lbl ? { label: lbl } : {}),
      });
      continue;
    }

    // Arrow-style messages: src -.-> dst : 1.1: reply | src -> dst : 1: msg() | src -- dst [: link]
    const arrowMatch =
      /^([A-Za-z0-9_.-]+)\s*(-\.->|-\.->?|\.\.>|-->|->|--)\s*([A-Za-z0-9_.-]+)(?:\s*:\s*(.+))?$/.exec(
        stripped
      );
    if (arrowMatch) {
      const src = arrowMatch[1]!;
      const op = arrowMatch[2]!;
      const dst = arrowMatch[3]!;
      const lbl = arrowMatch[4] ? helpers.unquote(arrowMatch[4].trim()) : undefined;
      ensureNode(src, 'object');
      ensureNode(dst, 'object');
      const isDashed = op.includes('.');
      const isUndirected = op === '--';
      edges.push({
        id: nextEdgeId(),
        sourceNodeId: src,
        targetNodeId: dst,
        lineStyle: isDashed ? 'dashed' : 'solid',
        markerEnd: isUndirected ? 'none' : 'openArrow',
        ...(lbl ? { label: lbl } : {}),
      });
      continue;
    }

    throw helpers.createError(`Unrecognized communication statement "${stripped}".`, lineNum, 1, 'SYNTAX_ERROR');
  }

  if (groupStack.length > 0) {
    throw helpers.createError('Unclosed communication group block (missing "}").', lines.length, 1, 'SYNTAX_ERROR');
  }

  if (nodes.length === 0) {
    throw helpers.createError(
      'Communication diagram must define at least one participant or link.',
      lines.length,
      1,
      'INVALID_GRAPH'
    );
  }

  return {
    ...(title ? { title } : {}),
    direction,
    nodes,
    edges,
    groups,
  };
}

export function serializeCommunicationDsl(
  config: FlowGraphConfig,
  includeHeader: boolean,
  formatText: (text: string, forceQuote?: boolean) => string
): string {
  const lines: string[] = [];
  if (includeHeader) {
    lines.push(`communication ${config.direction ?? 'LR'}`);
  }
  if (config.title) {
    lines.push(`title ${formatText(config.title, true)}`);
  }

  const emittedNodes = new Set<string>();
  const emitNode = (node: FlowNode, indent = ''): void => {
    emittedNodes.add(node.id);
    const kw =
      node.type === 'uml_comm_actor'
        ? 'actor'
        : node.type === 'uml_comm_component'
          ? 'component'
          : node.type === 'uml_comm_participant'
            ? 'participant'
            : 'object';
    lines.push(`${indent}${kw}(${node.id}, ${formatText(node.label, true)})`);
  };

  for (const grp of config.groups ?? []) {
    lines.push(`frame(${grp.id}, ${formatText(grp.label, true)}) {`);
    for (const node of config.nodes) {
      if (node.groupId === grp.id && !emittedNodes.has(node.id)) {
        emitNode(node, '  ');
      }
    }
    lines.push('}');
  }
  for (const node of config.nodes) {
    if (!emittedNodes.has(node.id)) {
      emitNode(node);
    }
  }

  for (const edge of config.edges) {
    const op =
      edge.lineStyle === 'dashed'
        ? '-.->'
        : edge.markerEnd === 'none'
          ? '--'
          : '->';
    const lbl = edge.label ? ` : ${edge.label}` : '';
    lines.push(`${edge.sourceNodeId} ${op} ${edge.targetNodeId}${lbl}`);
  }

  return lines.join('\n');
}
