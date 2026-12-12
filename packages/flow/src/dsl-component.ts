import type { DslErrorFactory } from './dsl-sequence.js';
import type {
  FlowEdge,
  FlowGraphConfig,
  FlowGroup,
  FlowLayoutDirection,
  FlowNode,
  FlowPort,
  FlowPortDirection,
  FlowPortSide,
} from './types.js';

export interface ComponentDslParseHelpers {
  stripComment: (line: string) => string;
  unquote: (raw: string) => string;
  createError: DslErrorFactory;
}

export interface ComponentParseResult {
  title?: string;
  direction: FlowLayoutDirection;
  nodes: FlowNode[];
  edges: FlowEdge[];
  groups: FlowGroup[];
}

export const COMPONENT_NODE_TYPES = new Set<string>([
  'uml_component',
  'uml_interface',
  'uml_artifact',
  'uml_database',
]);

const BOUNDARY_PALETTE = ['#2563eb', '#0d9488', '#7c3aed', '#d97706'];
const VALID_PORT_SIDES = new Set<FlowPortSide>(['left', 'right', 'top', 'bottom']);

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
    throw createError('Unclosed string literal in component arguments.', lineNum, 1, 'UNCLOSED_STRING');
  }

  parts.push(unquote(current.trim()));
  return parts;
}

function validateCompId(id: string, lineNum: number, createError: DslErrorFactory): void {
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(id)) {
    throw createError(`Invalid component identifier "${id}".`, lineNum, 1, 'INVALID_COMPONENT_ID');
  }
}

function parseEndpoint(
  raw: string,
  lineNum: number,
  createError: DslErrorFactory
): { nodeId: string; portId?: string } {
  const dotIdx = raw.indexOf('.');
  if (dotIdx < 0) {
    validateCompId(raw, lineNum, createError);
    return { nodeId: raw };
  }
  const nodeId = raw.slice(0, dotIdx);
  const portId = raw.slice(dotIdx + 1);
  if (!nodeId || !portId || portId.includes('.')) {
    throw createError(`Invalid component endpoint "${raw}". Expected nodeId or nodeId.portId.`, lineNum, 1, 'INVALID_ENDPOINT');
  }
  validateCompId(nodeId, lineNum, createError);
  validateCompId(portId, lineNum, createError);
  return { nodeId, portId };
}

export function parseComponentDslLines(
  lines: string[],
  startIndex: number,
  helpers: ComponentDslParseHelpers,
  defaultDirection: FlowLayoutDirection = 'LR'
): ComponentParseResult {
  let title: string | undefined;
  let direction: FlowLayoutDirection = defaultDirection;
  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  const edgeLines: Array<{ edge: FlowEdge; lineNum: number }> = [];
  const groups: FlowGroup[] = [];
  const nodeMap = new Map<string, FlowNode>();
  const seenGroupIds = new Set<string>();
  const blockStack: Array<
    | { kind: 'group'; id: string; openLine: number }
    | { kind: 'component'; node: FlowNode; openLine: number }
  > = [];
  let edgeSeq = 1;

  const activeGroupId = (): string | undefined => {
    for (let idx = blockStack.length - 1; idx >= 0; idx--) {
      const entry = blockStack[idx]!;
      if (entry.kind === 'group') return entry.id;
    }
    return undefined;
  };

  const activeComponent = (): FlowNode | undefined => {
    const top = blockStack[blockStack.length - 1];
    return top?.kind === 'component' ? top.node : undefined;
  };

  const pushNode = (node: FlowNode, lineNum: number): void => {
    if (nodeMap.has(node.id)) {
      throw helpers.createError(`Duplicate component element id "${node.id}".`, lineNum, 1, 'DUPLICATE_COMPONENT_ID');
    }
    nodeMap.set(node.id, node);
    nodes.push(node);
  };

  for (let i = startIndex; i < lines.length; i++) {
    const lineNum = i + 1;
    const stripped = helpers.stripComment(lines[i] ?? '').trim();
    if (!stripped) continue;

    if (stripped === '}') {
      if (blockStack.length === 0) {
        throw helpers.createError('Unexpected closing "}" outside component or subsystem block.', lineNum, 1, 'UNEXPECTED_CLOSE');
      }
      blockStack.pop();
      continue;
    }

    const titleMatch = /^title\s+(.+)$/i.exec(stripped);
    if (titleMatch) {
      const value = helpers.unquote(titleMatch[1]!.trim());
      if (!value) {
        throw helpers.createError('Component diagram title cannot be empty.', lineNum, 1, 'INVALID_COMPONENT_TITLE');
      }
      title = value;
      continue;
    }

    const dirMatch = /^direction\s+(LR|RL|TB|BT|TD)$/i.exec(stripped);
    if (dirMatch) {
      const upper = dirMatch[1]!.toUpperCase();
      direction = (upper === 'TD' ? 'TB' : upper) as FlowLayoutDirection;
      continue;
    }

    const boundaryMatch = /^(subsystem|package|boundary)\s*\((.*)\)\s*\{$/i.exec(stripped);
    if (boundaryMatch) {
      if (activeComponent()) {
        throw helpers.createError('Cannot nest a subsystem/package inside a component block.', lineNum, 1, 'INVALID_NESTING');
      }
      const args = splitCallArgs(boundaryMatch[2]!, lineNum, helpers.unquote, helpers.createError);
      const id = args[0]?.trim() ?? '';
      if (!id) {
        throw helpers.createError(`${boundaryMatch[1]}() requires a group id.`, lineNum, 1, 'MISSING_COMPONENT_ARG');
      }
      validateCompId(id, lineNum, helpers.createError);
      if (seenGroupIds.has(id)) {
        throw helpers.createError(`Duplicate subsystem/package id "${id}".`, lineNum, 1, 'DUPLICATE_COMPONENT_ID');
      }
      seenGroupIds.add(id);
      groups.push({
        id,
        label: args[1]?.trim() ? args[1] : id,
        color: BOUNDARY_PALETTE[groups.length % BOUNDARY_PALETTE.length],
        padding: 32,
      });
      blockStack.push({ kind: 'group', id, openLine: lineNum });
      continue;
    }

    const compBlockMatch = /^component\s*\((.*)\)\s*\{$/i.exec(stripped);
    if (compBlockMatch) {
      if (activeComponent()) {
        throw helpers.createError('Component blocks cannot be nested directly.', lineNum, 1, 'INVALID_NESTING');
      }
      const args = splitCallArgs(compBlockMatch[1]!, lineNum, helpers.unquote, helpers.createError);
      const id = args[0]?.trim() ?? '';
      if (!id) {
        throw helpers.createError('component() requires an id.', lineNum, 1, 'MISSING_COMPONENT_ARG');
      }
      validateCompId(id, lineNum, helpers.createError);
      const label = args[1]?.trim() ? args[1] : id;
      const subtitle = args[2] || undefined;
      const groupId = activeGroupId();
      const compNode: FlowNode = {
        id,
        label,
        ...(subtitle ? { subtitle } : {}),
        type: 'uml_component',
        icon: 'component',
        stereotype: 'component',
        shape: 'rect',
        color: '#2563eb',
        x: 0,
        y: 0,
        width: 214,
        height: subtitle ? 88 : 82,
        ports: [],
        ...(groupId ? { groupId } : {}),
      };
      pushNode(compNode, lineNum);
      blockStack.push({ kind: 'component', node: compNode, openLine: lineNum });
      continue;
    }

    const callMatch = /^([A-Za-z_][A-Za-z0-9_]*)\s*\((.*)\)$/.exec(stripped);
    if (!callMatch) {
      throw helpers.createError(`Unrecognized component statement "${stripped}".`, lineNum, 1, 'SYNTAX_ERROR');
    }

    const fnName = callMatch[1]!.toLowerCase();
    const args = splitCallArgs(callMatch[2]!, lineNum, helpers.unquote, helpers.createError);

    if (fnName === 'port') {
      const parentComp = activeComponent();
      if (!parentComp) {
        throw helpers.createError('port() must be declared inside a component(...) { ... } block.', lineNum, 1, 'INVALID_PORT_SCOPE');
      }
      const pid = args[0]?.trim() ?? '';
      if (!pid) {
        throw helpers.createError('port() requires a port id.', lineNum, 1, 'MISSING_COMPONENT_ARG');
      }
      validateCompId(pid, lineNum, helpers.createError);
      const existingPorts = parentComp.ports ?? [];
      if (existingPorts.some((p) => p.id === pid)) {
        throw helpers.createError(`Duplicate port id "${pid}" on component "${parentComp.id}".`, lineNum, 1, 'DUPLICATE_PORT_ID');
      }
      const label = args[1]?.trim() ? args[1] : pid;
      const rawDir = (args[2] ?? 'out').trim().toLowerCase();
      if (rawDir !== 'in' && rawDir !== 'out') {
        throw helpers.createError(`Invalid port direction "${args[2]}". Expected "in" or "out".`, lineNum, 1, 'INVALID_PORT_DIRECTION');
      }
      const rawSide = args[3]?.trim().toLowerCase();
      if (rawSide && !VALID_PORT_SIDES.has(rawSide as FlowPortSide)) {
        throw helpers.createError(`Invalid port side "${args[3]}". Expected left, right, top, or bottom.`, lineNum, 1, 'INVALID_PORT_SIDE');
      }
      const portSpec: FlowPort = {
        id: pid,
        label,
        direction: rawDir as FlowPortDirection,
        ...(rawSide ? { side: rawSide as FlowPortSide } : {}),
      };
      existingPorts.push(portSpec);
      parentComp.ports = existingPorts;
      continue;
    }

    if (activeComponent()) {
      throw helpers.createError(
        `Unexpected directive "${fnName}()" inside component block; only port() declarations are valid.`,
        lineNum,
        1,
        'INVALID_COMPONENT_MEMBER'
      );
    }

    if (fnName === 'component' || fnName === 'interface' || fnName === 'artifact' || fnName === 'database') {
      const id = args[0]?.trim() ?? '';
      if (!id) {
        throw helpers.createError(`${fnName}() requires an element id.`, lineNum, 1, 'MISSING_COMPONENT_ARG');
      }
      validateCompId(id, lineNum, helpers.createError);
      const label = args[1]?.trim() ? args[1] : id;
      const subtitle = args[2] || undefined;
      const groupId = activeGroupId();

      if (fnName === 'component') {
        pushNode(
          {
            id,
            label,
            ...(subtitle ? { subtitle } : {}),
            type: 'uml_component',
            icon: 'component',
            stereotype: 'component',
            shape: 'rect',
            color: '#2563eb',
            x: 0,
            y: 0,
            width: 214,
            height: subtitle ? 88 : 82,
            ...(groupId ? { groupId } : {}),
          },
          lineNum
        );
      } else if (fnName === 'interface') {
        pushNode(
          {
            id,
            label,
            ...(subtitle ? { subtitle } : {}),
            type: 'uml_interface',
            stereotype: 'interface',
            shape: 'circle',
            color: '#0d9488',
            x: 0,
            y: 0,
            width: 112,
            height: 76,
            ...(groupId ? { groupId } : {}),
          },
          lineNum
        );
      } else if (fnName === 'artifact') {
        pushNode(
          {
            id,
            label,
            ...(subtitle ? { subtitle } : {}),
            type: 'uml_artifact',
            icon: 'script',
            stereotype: 'artifact',
            shape: 'rect',
            color: '#7c3aed',
            x: 0,
            y: 0,
            width: 204,
            height: subtitle ? 86 : 80,
            ...(groupId ? { groupId } : {}),
          },
          lineNum
        );
      } else {
        pushNode(
          {
            id,
            label,
            ...(subtitle ? { subtitle } : {}),
            type: 'uml_database',
            icon: 'db',
            shape: 'cylinder',
            color: '#0284c7',
            x: 0,
            y: 0,
            width: 184,
            height: 76,
            ...(groupId ? { groupId } : {}),
          },
          lineNum
        );
      }
      continue;
    }

    if (
      fnName === 'provides' ||
      fnName === 'requires' ||
      fnName === 'assembly' ||
      fnName === 'connect' ||
      fnName === 'delegates' ||
      fnName === 'depends'
    ) {
      const rawSrc = args[0]?.trim() ?? '';
      const rawDst = args[1]?.trim() ?? '';
      if (!rawSrc || !rawDst) {
        throw helpers.createError(`${fnName}() requires source and target endpoints.`, lineNum, 1, 'MISSING_COMPONENT_ARG');
      }
      const src = parseEndpoint(rawSrc, lineNum, helpers.createError);
      const dst = parseEndpoint(rawDst, lineNum, helpers.createError);
      const explicitLabel = args[2] || undefined;

      let edge: FlowEdge;
      if (fnName === 'provides') {
        edge = {
          id: `cmp_e${edgeSeq++}`,
          sourceNodeId: src.nodeId,
          ...(src.portId ? { sourcePortId: src.portId } : {}),
          targetNodeId: dst.nodeId,
          ...(dst.portId ? { targetPortId: dst.portId } : {}),
          ...(explicitLabel ? { label: explicitLabel } : {}),
          routing: 'orthogonal',
          lineStyle: 'solid',
          markerStart: 'none',
          markerEnd: 'lollipop',
          data: { kind: 'provides' },
        };
      } else if (fnName === 'requires') {
        edge = {
          id: `cmp_e${edgeSeq++}`,
          sourceNodeId: src.nodeId,
          ...(src.portId ? { sourcePortId: src.portId } : {}),
          targetNodeId: dst.nodeId,
          ...(dst.portId ? { targetPortId: dst.portId } : {}),
          ...(explicitLabel ? { label: explicitLabel } : {}),
          routing: 'orthogonal',
          lineStyle: 'solid',
          markerStart: 'none',
          markerEnd: 'socket',
          data: { kind: 'requires' },
        };
      } else if (fnName === 'assembly' || fnName === 'connect') {
        edge = {
          id: `cmp_e${edgeSeq++}`,
          sourceNodeId: src.nodeId,
          ...(src.portId ? { sourcePortId: src.portId } : {}),
          targetNodeId: dst.nodeId,
          ...(dst.portId ? { targetPortId: dst.portId } : {}),
          ...(explicitLabel ? { label: explicitLabel } : {}),
          routing: 'orthogonal',
          lineStyle: 'solid',
          markerStart: 'lollipop',
          markerEnd: 'socket',
          data: { kind: 'assembly' },
        };
      } else if (fnName === 'delegates') {
        edge = {
          id: `cmp_e${edgeSeq++}`,
          sourceNodeId: src.nodeId,
          ...(src.portId ? { sourcePortId: src.portId } : {}),
          targetNodeId: dst.nodeId,
          ...(dst.portId ? { targetPortId: dst.portId } : {}),
          label: explicitLabel ?? '<<delegate>>',
          routing: 'orthogonal',
          lineStyle: 'solid',
          markerStart: 'none',
          markerEnd: 'arrow',
          data: { kind: 'delegates' },
        };
      } else {
        edge = {
          id: `cmp_e${edgeSeq++}`,
          sourceNodeId: src.nodeId,
          ...(src.portId ? { sourcePortId: src.portId } : {}),
          targetNodeId: dst.nodeId,
          ...(dst.portId ? { targetPortId: dst.portId } : {}),
          label: explicitLabel ?? '<<use>>',
          routing: 'orthogonal',
          lineStyle: 'dashed',
          markerStart: 'none',
          markerEnd: 'openArrow',
          data: { kind: 'depends' },
        };
      }
      edges.push(edge);
      edgeLines.push({ edge, lineNum });
      continue;
    }

    throw helpers.createError(`Unsupported component directive "${callMatch[1]!}".`, lineNum, 1, 'UNKNOWN_COMPONENT_DIRECTIVE');
  }

  if (blockStack.length > 0) {
    const unclosed = blockStack[blockStack.length - 1]!;
    const label = unclosed.kind === 'group' ? unclosed.id : unclosed.node.id;
    throw helpers.createError(`Unclosed component or subsystem block "${label}".`, unclosed.openLine, 1, 'UNCLOSED_BLOCK');
  }

  for (const { edge, lineNum } of edgeLines) {
    const srcNode = nodeMap.get(edge.sourceNodeId);
    if (!srcNode) {
      throw helpers.createError(
        `Edge "${edge.id}" references unknown source component "${edge.sourceNodeId}".`,
        lineNum,
        1,
        'UNKNOWN_COMPONENT_NODE'
      );
    }
    if (edge.sourcePortId && !(srcNode.ports ?? []).some((p) => p.id === edge.sourcePortId)) {
      throw helpers.createError(
        `Edge "${edge.id}" references unknown source port "${edge.sourceNodeId}.${edge.sourcePortId}".`,
        lineNum,
        1,
        'UNKNOWN_COMPONENT_PORT'
      );
    }
    const dstNode = nodeMap.get(edge.targetNodeId);
    if (!dstNode) {
      throw helpers.createError(
        `Edge "${edge.id}" references unknown target component "${edge.targetNodeId}".`,
        lineNum,
        1,
        'UNKNOWN_COMPONENT_NODE'
      );
    }
    if (edge.targetPortId && !(dstNode.ports ?? []).some((p) => p.id === edge.targetPortId)) {
      throw helpers.createError(
        `Edge "${edge.id}" references unknown target port "${edge.targetNodeId}.${edge.targetPortId}".`,
        lineNum,
        1,
        'UNKNOWN_COMPONENT_PORT'
      );
    }
  }

  return {
    ...(title ? { title } : {}),
    direction,
    nodes,
    edges,
    groups,
  };
}

function serializeComponentNode(
  node: FlowNode,
  indent: string,
  formatText: (text: string, forceQuote?: boolean) => string
): string[] {
  const fnName =
    node.type === 'uml_interface'
      ? 'interface'
      : node.type === 'uml_artifact'
        ? 'artifact'
        : node.type === 'uml_database'
          ? 'database'
          : 'component';

  const args: string[] = [node.id, formatText(node.label, true)];
  if (node.subtitle) args.push(formatText(node.subtitle, true));

  if (fnName === 'component' && node.ports && node.ports.length > 0) {
    const out: string[] = [`${indent}component(${args.join(', ')}) {`];
    for (const port of node.ports) {
      const pArgs: string[] = [port.id, formatText(port.label ?? port.id, true), port.direction];
      if (port.side) pArgs.push(port.side);
      out.push(`${indent}  port(${pArgs.join(', ')})`);
    }
    out.push(`${indent}}`);
    return out;
  }

  return [`${indent}${fnName}(${args.join(', ')})`];
}

export function serializeComponentDsl(
  config: FlowGraphConfig,
  includeHeader: boolean,
  formatText: (text: string, forceQuote?: boolean) => string
): string {
  const lines: string[] = [];
  if (includeHeader) lines.push(`component ${config.direction ?? 'LR'}`);
  if (config.title) lines.push(`title ${formatText(config.title, true)}`);

  const emittedNodeIds = new Set<string>();
  for (const group of config.groups ?? []) {
    lines.push(`subsystem(${group.id}, ${formatText(group.label, true)}) {`);
    for (const member of config.nodes.filter((n) => n.groupId === group.id)) {
      emittedNodeIds.add(member.id);
      lines.push(...serializeComponentNode(member, '  ', formatText));
    }
    lines.push('}');
  }

  for (const node of config.nodes) {
    if (!emittedNodeIds.has(node.id)) {
      lines.push(...serializeComponentNode(node, '', formatText));
    }
  }

  for (const edge of config.edges) {
    const srcEndpoint = edge.sourcePortId ? `${edge.sourceNodeId}.${edge.sourcePortId}` : edge.sourceNodeId;
    const dstEndpoint = edge.targetPortId ? `${edge.targetNodeId}.${edge.targetPortId}` : edge.targetNodeId;
    const kind = edge.data?.['kind'];
    let fnName: string;
    if (kind === 'provides' || (edge.markerStart !== 'lollipop' && edge.markerEnd === 'lollipop')) {
      fnName = 'provides';
    } else if (kind === 'requires' || (edge.markerStart !== 'lollipop' && edge.markerEnd === 'socket')) {
      fnName = 'requires';
    } else if (kind === 'assembly' || (edge.markerStart === 'lollipop' && edge.markerEnd === 'socket')) {
      fnName = 'assembly';
    } else if (kind === 'delegates' || edge.label === '<<delegate>>') {
      fnName = 'delegates';
    } else {
      fnName = 'depends';
    }
    const args: string[] = [srcEndpoint, dstEndpoint];
    if (
      edge.label &&
      !(fnName === 'delegates' && edge.label === '<<delegate>>') &&
      !(fnName === 'depends' && edge.label === '<<use>>')
    ) {
      args.push(formatText(edge.label, true));
    }
    lines.push(`${fnName}(${args.join(', ')})`);
  }

  return lines.join('\n');
}
