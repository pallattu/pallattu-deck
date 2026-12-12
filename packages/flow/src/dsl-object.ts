import type { DslErrorFactory } from './dsl-sequence.js';
import type {
  FlowEdge,
  FlowEdgeMarker,
  FlowGraphConfig,
  FlowGroup,
  FlowLayoutDirection,
  FlowNode,
  FlowObjectSlot,
} from './types.js';

export interface ObjectDslParseHelpers {
  stripComment: (line: string) => string;
  unquote: (raw: string) => string;
  createError: DslErrorFactory;
}

export interface ObjectParseResult {
  title?: string;
  direction: FlowLayoutDirection;
  nodes: FlowNode[];
  edges: FlowEdge[];
  groups: FlowGroup[];
}

export const OBJECT_NODE_TYPES = new Set<string>(['uml_object']);

const SNAPSHOT_PALETTE = ['#2563eb', '#0d9488', '#7c3aed', '#d97706'];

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
    throw createError('Unclosed string literal in object arguments.', lineNum, 1, 'UNCLOSED_STRING');
  }

  parts.push(unquote(current.trim()));
  return parts;
}

function validateObjId(id: string, lineNum: number, createError: DslErrorFactory): void {
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(id)) {
    throw createError(`Invalid object identifier "${id}".`, lineNum, 1, 'INVALID_OBJECT_ID');
  }
}

function parseSlotLine(
  raw: string,
  lineNum: number,
  createError: DslErrorFactory
): FlowObjectSlot {
  const cleaned = raw.replace(/[;,]\s*$/, '').trim();
  const typedMatch = /^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*([^=]+?)\s*=\s*(.+)$/.exec(cleaned);
  if (typedMatch) {
    const name = typedMatch[1]!.trim();
    const type = typedMatch[2]!.trim();
    const value = typedMatch[3]!.trim();
    if (!type || !value) {
      throw createError(`Malformed typed object slot "${raw}".`, lineNum, 1, 'INVALID_OBJECT_SLOT');
    }
    return { name, type, value };
  }
  const plainMatch = /^([A-Za-z_][A-Za-z0-9_-]*)\s*=\s*(.+)$/.exec(cleaned);
  if (plainMatch) {
    const name = plainMatch[1]!.trim();
    const value = plainMatch[2]!.trim();
    if (!value) {
      throw createError(`Slot "${name}" requires a runtime value.`, lineNum, 1, 'INVALID_OBJECT_SLOT');
    }
    return { name, value };
  }
  throw createError(
    `Invalid object slot "${raw}". Expected "name = value" or "name : Type = value".`,
    lineNum,
    1,
    'INVALID_OBJECT_SLOT'
  );
}

function buildObjectDisplayLabel(id: string, rawSpec: string | undefined, unquote: (r: string) => string): string {
  if (!rawSpec) return id;
  const unquoted = unquote(rawSpec.trim());
  if (!unquoted) return id;
  if (unquoted.startsWith(':')) {
    const cls = unquoted.slice(1).trim();
    return cls ? `${id} : ${cls}` : id;
  }
  return unquoted;
}

export function parseObjectDslLines(
  lines: string[],
  startIndex: number,
  helpers: ObjectDslParseHelpers,
  defaultDirection: FlowLayoutDirection = 'LR'
): ObjectParseResult {
  let title: string | undefined;
  let direction: FlowLayoutDirection = defaultDirection;
  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  const edgeLines: Array<{ edge: FlowEdge; lineNum: number }> = [];
  const groups: FlowGroup[] = [];
  const seenNodeIds = new Set<string>();
  const seenGroupIds = new Set<string>();
  const blockStack: Array<
    | { kind: 'group'; id: string; openLine: number }
    | { kind: 'object'; node: FlowNode; openLine: number }
  > = [];
  let edgeSeq = 1;

  const activeGroupId = (): string | undefined => {
    for (let idx = blockStack.length - 1; idx >= 0; idx--) {
      const entry = blockStack[idx]!;
      if (entry.kind === 'group') return entry.id;
    }
    return undefined;
  };

  const activeObject = (): FlowNode | undefined => {
    const top = blockStack[blockStack.length - 1];
    return top?.kind === 'object' ? top.node : undefined;
  };

  for (let i = startIndex; i < lines.length; i++) {
    const lineNum = i + 1;
    const stripped = helpers.stripComment(lines[i] ?? '').trim();
    if (!stripped) continue;

    if (stripped === '}') {
      if (blockStack.length === 0) {
        throw helpers.createError('Unexpected closing "}" outside object or snapshot block.', lineNum, 1, 'UNEXPECTED_CLOSE');
      }
      blockStack.pop();
      continue;
    }

    const currentObj = activeObject();
    if (currentObj) {
      const stereoInline = /^<<\s*([^<>]+?)\s*>>$/.exec(stripped);
      const stereoCall = /^stereotype\s+(.+)$/i.exec(stripped);
      if (stereoInline) {
        currentObj.stereotype = stereoInline[1]!.trim();
        continue;
      }
      if (stereoCall) {
        currentObj.stereotype = helpers.unquote(stereoCall[1]!.trim());
        continue;
      }
      const slot = parseSlotLine(stripped, lineNum, helpers.createError);
      const slots = currentObj.slots ?? [];
      slots.push(slot);
      currentObj.slots = slots;
      continue;
    }

    const titleMatch = /^title\s+(.+)$/i.exec(stripped);
    if (titleMatch) {
      const value = helpers.unquote(titleMatch[1]!.trim());
      if (!value) {
        throw helpers.createError('Object diagram title cannot be empty.', lineNum, 1, 'INVALID_OBJECT_TITLE');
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

    const snapMatch = /^(snapshot|group|package)\s*\((.*)\)\s*\{$/i.exec(stripped);
    if (snapMatch) {
      const args = splitCallArgs(snapMatch[2]!, lineNum, helpers.unquote, helpers.createError);
      const id = args[0]?.trim() ?? '';
      if (!id) {
        throw helpers.createError(`${snapMatch[1]}() requires a group id.`, lineNum, 1, 'MISSING_OBJECT_ARG');
      }
      validateObjId(id, lineNum, helpers.createError);
      if (seenGroupIds.has(id)) {
        throw helpers.createError(`Duplicate snapshot group id "${id}".`, lineNum, 1, 'DUPLICATE_OBJECT_ID');
      }
      seenGroupIds.add(id);
      groups.push({
        id,
        label: args[1]?.trim() ? args[1] : id,
        color: SNAPSHOT_PALETTE[groups.length % SNAPSHOT_PALETTE.length],
        padding: 28,
      });
      blockStack.push({ kind: 'group', id, openLine: lineNum });
      continue;
    }

    // Object block form: object order1 "order104 : Order" { ... } or object order1 : Order { ... } or object order1 { ... }
    const objBlockMatch =
      /^object\s+([A-Za-z_][A-Za-z0-9_-]*)(?:\s+(?:"([^"]*)"|'([^']*)'|(:[^\{]+)))?\s*\{$/i.exec(
        stripped
      );
    if (objBlockMatch) {
      const id = objBlockMatch[1]!;
      validateObjId(id, lineNum, helpers.createError);
      if (seenNodeIds.has(id)) {
        throw helpers.createError(`Duplicate object id "${id}".`, lineNum, 1, 'DUPLICATE_OBJECT_ID');
      }
      seenNodeIds.add(id);
      const rawSpec = objBlockMatch[2] ?? objBlockMatch[3] ?? objBlockMatch[4];
      const label = buildObjectDisplayLabel(id, rawSpec, helpers.unquote);
      const groupId = activeGroupId();
      const objNode: FlowNode = {
        id,
        label,
        shape: 'object',
        type: 'uml_object',
        slots: [],
        x: 0,
        y: 0,
        ...(groupId ? { groupId } : {}),
      };
      nodes.push(objNode);
      blockStack.push({ kind: 'object', node: objNode, openLine: lineNum });
      continue;
    }

    // Inline object declaration: object id "inst : Class" or object id : Class or object(id, "inst : Class")
    const objSingleLine =
      /^object\s+([A-Za-z_][A-Za-z0-9_-]*)(?:\s+(?:"([^"]*)"|'([^']*)'|(:\s*.+)))?$/i.exec(
        stripped
      );
    if (objSingleLine) {
      const id = objSingleLine[1]!;
      validateObjId(id, lineNum, helpers.createError);
      if (seenNodeIds.has(id)) {
        throw helpers.createError(`Duplicate object id "${id}".`, lineNum, 1, 'DUPLICATE_OBJECT_ID');
      }
      seenNodeIds.add(id);
      const rawSpec = objSingleLine[2] ?? objSingleLine[3] ?? objSingleLine[4];
      const label = buildObjectDisplayLabel(id, rawSpec, helpers.unquote);
      const groupId = activeGroupId();
      nodes.push({
        id,
        label,
        shape: 'object',
        type: 'uml_object',
        x: 0,
        y: 0,
        ...(groupId ? { groupId } : {}),
      });
      continue;
    }

    // Inline link operators: a -- b, a --> b, a *-- b, a o-- b (optional |label| or : label)
    const linkOpMatch =
      /^([A-Za-z_][A-Za-z0-9_-]*)\s*(\*--|o--|-->|--)(?:\|([^|]+)\|)?\s*([A-Za-z_][A-Za-z0-9_-]*)(?:\s*:\s*(.+))?$/.exec(
        stripped
      );
    if (linkOpMatch) {
      const src = linkOpMatch[1]!;
      const op = linkOpMatch[2]!;
      const pipeLabel = linkOpMatch[3] ? helpers.unquote(linkOpMatch[3].trim()) : undefined;
      const dst = linkOpMatch[4]!;
      const colonLabel = linkOpMatch[5] ? helpers.unquote(linkOpMatch[5].trim()) : undefined;
      const label = pipeLabel ?? colonLabel;

      let markerStart: FlowEdgeMarker = 'none';
      let markerEnd: FlowEdgeMarker = 'none';
      if (op === '-->') markerEnd = 'openArrow';
      else if (op === '*--') markerStart = 'diamond';
      else if (op === 'o--') markerStart = 'openDiamond';

      const edge: FlowEdge = {
        id: `obj_e${edgeSeq++}`,
        sourceNodeId: src,
        targetNodeId: dst,
        ...(label ? { label } : {}),
        routing: 'orthogonal',
        lineStyle: 'solid',
        markerStart,
        markerEnd,
        data: { kind: op === '*--' ? 'composition' : op === 'o--' ? 'aggregation' : 'link' },
      };
      edges.push(edge);
      edgeLines.push({ edge, lineNum });
      continue;
    }

    const callMatch = /^([A-Za-z_][A-Za-z0-9_]*)\s*\((.*)\)$/.exec(stripped);
    if (callMatch) {
      const fnName = callMatch[1]!.toLowerCase();
      const args = splitCallArgs(callMatch[2]!, lineNum, helpers.unquote, helpers.createError);
      if (fnName === 'object') {
        const id = args[0]?.trim() ?? '';
        if (!id) {
          throw helpers.createError('object() requires an instance id.', lineNum, 1, 'MISSING_OBJECT_ARG');
        }
        validateObjId(id, lineNum, helpers.createError);
        if (seenNodeIds.has(id)) {
          throw helpers.createError(`Duplicate object id "${id}".`, lineNum, 1, 'DUPLICATE_OBJECT_ID');
        }
        seenNodeIds.add(id);
        const label = buildObjectDisplayLabel(id, args[1], helpers.unquote);
        const stereotype = args[2] || undefined;
        const groupId = activeGroupId();
        nodes.push({
          id,
          label,
          ...(stereotype ? { stereotype } : {}),
          shape: 'object',
          type: 'uml_object',
          x: 0,
          y: 0,
          ...(groupId ? { groupId } : {}),
        });
        continue;
      }

      if (fnName === 'link') {
        const src = args[0]?.trim() ?? '';
        const dst = args[1]?.trim() ?? '';
        if (!src || !dst) {
          throw helpers.createError('link() requires source and target instance ids.', lineNum, 1, 'MISSING_OBJECT_ARG');
        }
        validateObjId(src, lineNum, helpers.createError);
        validateObjId(dst, lineNum, helpers.createError);
        const label = args[2] || undefined;
        const sourceLabel = args[3] || undefined;
        const targetLabel = args[4] || undefined;
        const edge: FlowEdge = {
          id: `obj_e${edgeSeq++}`,
          sourceNodeId: src,
          targetNodeId: dst,
          ...(label ? { label } : {}),
          ...(sourceLabel ? { sourceLabel } : {}),
          ...(targetLabel ? { targetLabel } : {}),
          routing: 'orthogonal',
          lineStyle: 'solid',
          markerStart: 'none',
          markerEnd: 'none',
          data: { kind: 'link' },
        };
        edges.push(edge);
        edgeLines.push({ edge, lineNum });
        continue;
      }
    }

    throw helpers.createError(`Unrecognized object statement "${stripped}".`, lineNum, 1, 'SYNTAX_ERROR');
  }

  if (blockStack.length > 0) {
    const unclosed = blockStack[blockStack.length - 1]!;
    const label = unclosed.kind === 'group' ? unclosed.id : unclosed.node.id;
    throw helpers.createError(`Unclosed object or snapshot block "${label}".`, unclosed.openLine, 1, 'UNCLOSED_BLOCK');
  }

  for (const { edge, lineNum } of edgeLines) {
    if (!seenNodeIds.has(edge.sourceNodeId)) {
      throw helpers.createError(
        `Instance link "${edge.id}" references unknown source object "${edge.sourceNodeId}".`,
        lineNum,
        1,
        'UNKNOWN_OBJECT_NODE'
      );
    }
    if (!seenNodeIds.has(edge.targetNodeId)) {
      throw helpers.createError(
        `Instance link "${edge.id}" references unknown target object "${edge.targetNodeId}".`,
        lineNum,
        1,
        'UNKNOWN_OBJECT_NODE'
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

function serializeObjectNode(
  node: FlowNode,
  indent: string,
  formatText: (text: string, forceQuote?: boolean) => string
): string[] {
  const slots = node.slots ?? [];
  const headerLabel = node.label !== node.id ? ` ${formatText(node.label, true)}` : '';
  if (slots.length === 0 && !node.stereotype) {
    return [`${indent}object ${node.id}${headerLabel}`];
  }
  const lines: string[] = [`${indent}object ${node.id}${headerLabel} {`];
  if (node.stereotype) {
    lines.push(`${indent}  <<${node.stereotype}>>`);
  }
  for (const slot of slots) {
    lines.push(
      slot.type
        ? `${indent}  ${slot.name} : ${slot.type} = ${slot.value}`
        : `${indent}  ${slot.name} = ${slot.value}`
    );
  }
  lines.push(`${indent}}`);
  return lines;
}

export function serializeObjectDsl(
  config: FlowGraphConfig,
  includeHeader: boolean,
  formatText: (text: string, forceQuote?: boolean) => string
): string {
  const lines: string[] = [];
  if (includeHeader) lines.push(`object ${config.direction ?? 'LR'}`);
  if (config.title) lines.push(`title ${formatText(config.title, true)}`);

  const emittedNodeIds = new Set<string>();
  for (const group of config.groups ?? []) {
    lines.push(`snapshot(${group.id}, ${formatText(group.label, true)}) {`);
    for (const member of config.nodes.filter((n) => n.groupId === group.id)) {
      emittedNodeIds.add(member.id);
      lines.push(...serializeObjectNode(member, '  ', formatText));
    }
    lines.push('}');
  }

  for (const node of config.nodes) {
    if (!emittedNodeIds.has(node.id)) {
      lines.push(...serializeObjectNode(node, '', formatText));
    }
  }

  for (const edge of config.edges) {
    if (edge.sourceLabel || edge.targetLabel) {
      const args: string[] = [edge.sourceNodeId, edge.targetNodeId];
      args.push(edge.label ? formatText(edge.label, true) : '""');
      args.push(edge.sourceLabel ? formatText(edge.sourceLabel, true) : '""');
      if (edge.targetLabel) args.push(formatText(edge.targetLabel, true));
      lines.push(`link(${args.join(', ')})`);
      continue;
    }
    let op = '--';
    if (edge.markerStart === 'diamond') op = '*--';
    else if (edge.markerStart === 'openDiamond') op = 'o--';
    else if (edge.markerEnd === 'openArrow' || edge.markerEnd === 'arrow') op = '-->';
    const labelPart = edge.label ? ` : ${edge.label}` : '';
    lines.push(`${edge.sourceNodeId} ${op} ${edge.targetNodeId}${labelPart}`);
  }

  return lines.join('\n');
}
