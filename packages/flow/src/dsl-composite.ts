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

export interface CompositeDslParseHelpers {
  stripComment: (line: string) => string;
  unquote: (raw: string) => string;
  createError: DslErrorFactory;
}

export interface CompositeParseResult {
  title?: string;
  direction: FlowLayoutDirection;
  nodes: FlowNode[];
  edges: FlowEdge[];
  groups: FlowGroup[];
}

export const COMPOSITE_NODE_TYPES = new Set<string>([
  'uml_composite_part',
  'uml_composite_port',
  'uml_composite_collab',
]);

const VALID_PORT_SIDES = new Set<FlowPortSide>(['left', 'right', 'top', 'bottom']);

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

function parseEndpoint(
  raw: string,
  lineNum: number,
  createError: DslErrorFactory
): { nodeId: string; portId?: string } {
  const dotIdx = raw.indexOf('.');
  if (dotIdx < 0) {
    if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(raw)) {
      throw createError(`Invalid composite endpoint "${raw}".`, lineNum, 1, 'INVALID_ID');
    }
    return { nodeId: raw };
  }
  const nodeId = raw.slice(0, dotIdx);
  const portId = raw.slice(dotIdx + 1);
  if (!nodeId || !portId || portId.includes('.')) {
    throw createError(`Invalid composite endpoint "${raw}". Expected nodeId or nodeId.portId.`, lineNum, 1, 'INVALID_ENDPOINT');
  }
  return { nodeId, portId };
}

export function parseCompositeDslLines(
  lines: string[],
  startIndex: number,
  helpers: CompositeDslParseHelpers,
  defaultDirection: FlowLayoutDirection = 'LR'
): CompositeParseResult {
  let title: string | undefined;
  let direction: FlowLayoutDirection = defaultDirection;
  const nodes: FlowNode[] = [];
  const nodeById = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];
  const groups: FlowGroup[] = [];
  const groupIds = new Set<string>();
  const usedEdgeIds = new Set<string>();

  const blockStack: Array<{ kind: 'classifier'; groupId: string } | { kind: 'part'; node: FlowNode }> = [];

  const activeGroupId = (): string | undefined => {
    for (let k = blockStack.length - 1; k >= 0; k--) {
      const entry = blockStack[k]!;
      if (entry.kind === 'classifier') return entry.groupId;
    }
    return undefined;
  };

  const activePartNode = (): FlowNode | undefined => {
    const top = blockStack[blockStack.length - 1];
    return top?.kind === 'part' ? top.node : undefined;
  };

  const nextEdgeId = (): string => {
    let idx = edges.length + 1;
    while (usedEdgeIds.has(`cs_${idx}`)) idx++;
    const id = `cs_${idx}`;
    usedEdgeIds.add(id);
    return id;
  };

  const makePartNode = (
    id: string,
    label: string,
    kind: 'part' | 'port' | 'collaboration',
    subtitle?: string
  ): FlowNode => {
    const gid = activeGroupId();
    const isHoriz = direction === 'LR' || direction === 'RL';
    const node: FlowNode = {
      id,
      label: label || id,
      type:
        kind === 'port'
          ? 'uml_composite_port'
          : kind === 'collaboration'
            ? 'uml_composite_collab'
            : 'uml_composite_part',
      shape: kind === 'collaboration' ? 'stadium' : 'rect',
      ...(kind === 'collaboration' ? { stereotype: 'collaboration' } : kind === 'port' ? { stereotype: 'port' } : {}),
      ...(subtitle ? { subtitle } : {}),
      ...(gid ? { groupId: gid } : {}),
      color: kind === 'port' ? '#0d9488' : kind === 'collaboration' ? '#7c3aed' : '#2563eb',
      x: 0,
      y: 0,
      width: kind === 'port' ? 148 : 196,
      height: kind === 'port' ? 62 : 76,
      ports: [
        { id: 'in', direction: 'in', side: isHoriz ? 'left' : 'top' },
        { id: 'out', direction: 'out', side: isHoriz ? 'right' : 'bottom' },
      ],
    };
    nodes.push(node);
    nodeById.set(id, node);
    return node;
  };

  for (let i = startIndex; i < lines.length; i++) {
    const lineNum = i + 1;
    const stripped = helpers.stripComment(lines[i] ?? '').trim();
    if (!stripped) continue;

    if (stripped === '}') {
      if (blockStack.length === 0) {
        throw helpers.createError('Unexpected closing "}" outside classifier or part block.', lineNum, 1, 'SYNTAX_ERROR');
      }
      blockStack.pop();
      continue;
    }

    const titleMatch = /^title\s+(.+)$/i.exec(stripped);
    if (titleMatch) {
      const value = helpers.unquote(titleMatch[1]!.trim());
      if (!value) {
        throw helpers.createError('Composite diagram title cannot be empty.', lineNum, 1, 'SYNTAX_ERROR');
      }
      title = value;
      continue;
    }

    const dirMatch = /^direction\s+(LR|RL|TB|BT|TD)$/i.exec(stripped);
    if (dirMatch) {
      const rawDir = dirMatch[1]!.toUpperCase();
      direction = rawDir === 'TD' ? 'TB' : (rawDir as FlowLayoutDirection);
      continue;
    }

    // Classifier structured container: classifier(id, "Label") {  | classifier id "Label" {
    const clsCall = /^(?:classifier|structure|container)\s*\(([^)]+)\)\s*\{$/i.exec(stripped);
    const clsWord = !clsCall
      ? /^(?:classifier|structure|container)\s+([A-Za-z0-9_.-]+)(?:\s+("[^"]*"|'[^']*'))?\s*\{$/i.exec(stripped)
      : null;
    if (clsCall || clsWord) {
      if (activePartNode()) {
        throw helpers.createError('Cannot nest classifier block inside a part block.', lineNum, 1, 'SYNTAX_ERROR');
      }
      let gid = '';
      let glabel = '';
      if (clsCall) {
        const args = splitArgs(clsCall[1]!);
        gid = helpers.unquote(args[0] ?? '');
        glabel = args[1] ? helpers.unquote(args[1]) : gid;
      } else if (clsWord) {
        gid = clsWord[1]!;
        glabel = clsWord[2] ? helpers.unquote(clsWord[2]) : gid;
      }
      if (!gid || groupIds.has(gid)) {
        throw helpers.createError(`Invalid or duplicate classifier id "${gid}".`, lineNum, 1, 'DUPLICATE_ID');
      }
      const parentGroupId = activeGroupId();
      groupIds.add(gid);
      groups.push({
        id: gid,
        label: glabel || gid,
        variant: 'composite',
        ...(parentGroupId ? { parentGroupId } : {}),
      });
      blockStack.push({ kind: 'classifier', groupId: gid });
      continue;
    }

    // Part with nested ports block: part(id, "Label", "Sub"?) { | part id "Label" {
    const partBlockCall = /^part\s*\(([^)]+)\)\s*\{$/i.exec(stripped);
    const partBlockWord = !partBlockCall
      ? /^part\s+([A-Za-z0-9_.-]+)(?:\s+("[^"]*"|'[^']*'))?\s*\{$/i.exec(stripped)
      : null;
    if (partBlockCall || partBlockWord) {
      let id = '';
      let label = '';
      let subtitle: string | undefined;
      if (partBlockCall) {
        const args = splitArgs(partBlockCall[1]!);
        id = helpers.unquote(args[0] ?? '');
        label = args[1] ? helpers.unquote(args[1]) : id;
        subtitle = args[2] ? helpers.unquote(args[2]) : undefined;
      } else if (partBlockWord) {
        id = partBlockWord[1]!;
        label = partBlockWord[2] ? helpers.unquote(partBlockWord[2]) : id;
      }
      if (!id || nodeById.has(id)) {
        throw helpers.createError(`Invalid or duplicate part id "${id}".`, lineNum, 1, 'DUPLICATE_ID');
      }
      const node = makePartNode(id, label, 'part', subtitle);
      // Clear default placeholder ports so explicit port(...) declarations inside block own ports cleanly
      node.ports = [];
      blockStack.push({ kind: 'part', node });
      continue;
    }

    // Port inside a part block -> attaches FlowPort to part node
    // Port outside a part block -> boundary port node inside classifier
    const portCall = /^port\s*\(([^)]+)\)$/i.exec(stripped);
    const portWord = !portCall
      ? /^port\s+([A-Za-z0-9_.-]+)(?:\s+("[^"]*"|'[^']*'))?(?:\s+(in|out))?(?:\s+(left|right|top|bottom))?$/i.exec(
          stripped
        )
      : null;
    if (portCall || portWord) {
      let pid = '';
      let plabel = '';
      let pdir: FlowPortDirection = 'out';
      let pside: FlowPortSide | undefined;
      if (portCall) {
        const args = splitArgs(portCall[1]!);
        pid = helpers.unquote(args[0] ?? '');
        plabel = args[1] ? helpers.unquote(args[1]) : pid;
        const dirRaw = args[2] ? helpers.unquote(args[2]).toLowerCase() : 'out';
        if (dirRaw === 'in' || dirRaw === 'out') pdir = dirRaw;
        const sideRaw = args[3] ? (helpers.unquote(args[3]).toLowerCase() as FlowPortSide) : undefined;
        if (sideRaw && VALID_PORT_SIDES.has(sideRaw)) pside = sideRaw;
      } else if (portWord) {
        pid = portWord[1]!;
        plabel = portWord[2] ? helpers.unquote(portWord[2]) : pid;
        if (portWord[3]) pdir = portWord[3].toLowerCase() as FlowPortDirection;
        if (portWord[4]) pside = portWord[4].toLowerCase() as FlowPortSide;
      }
      if (!pid) {
        throw helpers.createError('Port declaration requires an id.', lineNum, 1, 'MISSING_ID');
      }
      const ownerPart = activePartNode();
      if (ownerPart) {
        const ports: FlowPort[] = ownerPart.ports ?? [];
        if (ports.some((p) => p.id === pid)) {
          throw helpers.createError(`Duplicate port id "${pid}" on part "${ownerPart.id}".`, lineNum, 1, 'DUPLICATE_ID');
        }
        ports.push({
          id: pid,
          label: plabel || pid,
          direction: pdir,
          ...(pside ? { side: pside } : {}),
        });
        ownerPart.ports = ports;
      } else {
        if (nodeById.has(pid)) {
          throw helpers.createError(`Duplicate boundary port id "${pid}".`, lineNum, 1, 'DUPLICATE_ID');
        }
        makePartNode(pid, plabel || pid, 'port');
      }
      continue;
    }

    // Flat node declaration: part(...) / collaboration(...)
    const nodeCall = /^(part|collaboration)\s*\(([^)]+)\)$/i.exec(stripped);
    const nodeWord = !nodeCall
      ? /^(part|collaboration)\s+([A-Za-z0-9_.-]+)(?:\s+("[^"]*"|'[^']*'))?(?:\s+("[^"]*"|'[^']*'))?$/i.exec(
          stripped
        )
      : null;
    if (nodeCall || nodeWord) {
      const kw = (nodeCall ? nodeCall[1]! : nodeWord![1]!).toLowerCase() as 'part' | 'collaboration';
      let id = '';
      let label = '';
      let subtitle: string | undefined;
      if (nodeCall) {
        const args = splitArgs(nodeCall[2]!);
        id = helpers.unquote(args[0] ?? '');
        label = args[1] ? helpers.unquote(args[1]) : id;
        subtitle = args[2] ? helpers.unquote(args[2]) : undefined;
      } else if (nodeWord) {
        id = nodeWord[2]!;
        label = nodeWord[3] ? helpers.unquote(nodeWord[3]) : id;
        subtitle = nodeWord[4] ? helpers.unquote(nodeWord[4]) : undefined;
      }
      if (!id || nodeById.has(id)) {
        throw helpers.createError(`Invalid or duplicate ${kw} id "${id}".`, lineNum, 1, 'DUPLICATE_ID');
      }
      makePartNode(id, label || id, kw, subtitle);
      continue;
    }

    // Function-style connectors: assembly(a, b, "ILabel") | delegate(a, b, "Label") | connect(a, b, "Label")
    const fnConnMatch = /^(assembly|delegate|connect)\s*\(([^)]+)\)$/i.exec(stripped);
    if (fnConnMatch) {
      const kind = fnConnMatch[1]!.toLowerCase();
      const args = splitArgs(fnConnMatch[2]!);
      if (args.length < 2) {
        throw helpers.createError(`${kind}() requires source and target endpoints.`, lineNum, 1, 'INVALID_EDGE');
      }
      const src = parseEndpoint(helpers.unquote(args[0]!), lineNum, helpers.createError);
      const dst = parseEndpoint(helpers.unquote(args[1]!), lineNum, helpers.createError);
      const lbl = args[2] ? helpers.unquote(args[2]) : undefined;
      if (!nodeById.has(src.nodeId)) makePartNode(src.nodeId, src.nodeId, 'part');
      if (!nodeById.has(dst.nodeId)) makePartNode(dst.nodeId, dst.nodeId, 'part');
      edges.push({
        id: nextEdgeId(),
        sourceNodeId: src.nodeId,
        ...(src.portId ? { sourcePortId: src.portId } : {}),
        targetNodeId: dst.nodeId,
        ...(dst.portId ? { targetPortId: dst.portId } : {}),
        lineStyle: kind === 'delegate' ? 'dashed' : 'solid',
        markerStart: kind === 'assembly' ? 'socket' : 'none',
        markerEnd: kind === 'assembly' ? 'lollipop' : kind === 'delegate' ? 'openArrow' : 'none',
        ...(lbl ? { label: lbl } : {}),
      });
      continue;
    }

    // Arrow-style connectors: a -(o b : ILabel | a -.-> b : <<delegate>> | a -> b : label | a -- b : label
    const arrowMatch =
      /^([A-Za-z0-9_.-]+)\s*(-\(o|-\.->|-->|->|--)\s*([A-Za-z0-9_.-]+)(?:\s*:\s*(.+))?$/.exec(stripped);
    if (arrowMatch) {
      const src = parseEndpoint(arrowMatch[1]!, lineNum, helpers.createError);
      const op = arrowMatch[2]!;
      const dst = parseEndpoint(arrowMatch[3]!, lineNum, helpers.createError);
      const lbl = arrowMatch[4] ? helpers.unquote(arrowMatch[4].trim()) : undefined;
      if (!nodeById.has(src.nodeId)) makePartNode(src.nodeId, src.nodeId, 'part');
      if (!nodeById.has(dst.nodeId)) makePartNode(dst.nodeId, dst.nodeId, 'part');
      edges.push({
        id: nextEdgeId(),
        sourceNodeId: src.nodeId,
        ...(src.portId ? { sourcePortId: src.portId } : {}),
        targetNodeId: dst.nodeId,
        ...(dst.portId ? { targetPortId: dst.portId } : {}),
        lineStyle: op === '-.->' ? 'dashed' : 'solid',
        markerStart: op === '-(o' ? 'socket' : 'none',
        markerEnd: op === '-(o' ? 'lollipop' : op === '--' ? 'none' : 'openArrow',
        ...(lbl ? { label: lbl } : {}),
      });
      continue;
    }

    throw helpers.createError(`Unrecognized composite structure statement "${stripped}".`, lineNum, 1, 'SYNTAX_ERROR');
  }

  if (blockStack.length > 0) {
    throw helpers.createError('Unclosed composite classifier or part block (missing "}").', lines.length, 1, 'SYNTAX_ERROR');
  }

  if (nodes.length === 0) {
    throw helpers.createError(
      'Composite structure diagram must define at least one part, port, or connector.',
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

function isDefaultPlaceholderPorts(
  ports: FlowPort[] | undefined,
  direction: FlowLayoutDirection
): boolean {
  if (!ports || ports.length === 0) return true;
  if (ports.length !== 2) return false;
  const isHoriz = direction === 'LR' || direction === 'RL';
  const defaultInSide: FlowPortSide = isHoriz ? 'left' : 'top';
  const defaultOutSide: FlowPortSide = isHoriz ? 'right' : 'bottom';
  const inPort = ports.find((p) => p.id === 'in' && p.direction === 'in');
  const outPort = ports.find((p) => p.id === 'out' && p.direction === 'out');
  if (!inPort || !outPort) return false;
  const isDefaultIn = !inPort.label && (!inPort.side || inPort.side === defaultInSide);
  const isDefaultOut = !outPort.label && (!outPort.side || outPort.side === defaultOutSide);
  return isDefaultIn && isDefaultOut;
}

export function serializeCompositeDsl(
  config: FlowGraphConfig,
  includeHeader: boolean,
  formatText: (text: string, forceQuote?: boolean) => string
): string {
  const dir: FlowLayoutDirection = config.direction ?? 'LR';
  const lines: string[] = [];
  if (includeHeader) {
    lines.push(`composite ${dir}`);
  }
  if (config.title) {
    lines.push(`title ${formatText(config.title, true)}`);
  }

  const emittedNodes = new Set<string>();
  const childrenByParent = new Map<string, FlowGroup[]>();
  const roots: FlowGroup[] = [];
  for (const grp of config.groups ?? []) {
    if (grp.parentGroupId) {
      const list = childrenByParent.get(grp.parentGroupId) ?? [];
      list.push(grp);
      childrenByParent.set(grp.parentGroupId, list);
    } else {
      roots.push(grp);
    }
  }

  const emitNode = (node: FlowNode, indent: string): void => {
    emittedNodes.add(node.id);
    if (node.type === 'uml_composite_port') {
      lines.push(`${indent}port(${node.id}, ${formatText(node.label, true)})`);
      return;
    }
    if (node.type === 'uml_composite_collab') {
      lines.push(`${indent}collaboration(${node.id}, ${formatText(node.label, true)})`);
      return;
    }
    const subPart = node.subtitle ? `, ${formatText(node.subtitle, true)}` : '';
    const ports = node.ports ?? [];
    if (!isDefaultPlaceholderPorts(ports, dir)) {
      lines.push(`${indent}part(${node.id}, ${formatText(node.label, true)}${subPart}) {`);
      for (const p of ports) {
        const sidePart = p.side ? `, ${p.side}` : '';
        lines.push(`${indent}  port(${p.id}, ${formatText(p.label ?? p.id, true)}, ${p.direction}${sidePart})`);
      }
      lines.push(`${indent}}`);
    } else {
      lines.push(`${indent}part(${node.id}, ${formatText(node.label, true)}${subPart})`);
    }
  };

  const emitGroup = (grp: FlowGroup, indent: string): void => {
    lines.push(`${indent}classifier(${grp.id}, ${formatText(grp.label, true)}) {`);
    for (const child of childrenByParent.get(grp.id) ?? []) {
      emitGroup(child, `${indent}  `);
    }
    for (const node of config.nodes) {
      if (node.groupId === grp.id && !emittedNodes.has(node.id)) {
        emitNode(node, `${indent}  `);
      }
    }
    lines.push(`${indent}}`);
  };

  for (const r of roots) {
    emitGroup(r, '');
  }
  for (const node of config.nodes) {
    if (!emittedNodes.has(node.id)) {
      emitNode(node, '');
    }
  }

  for (const edge of config.edges) {
    const src = edge.sourcePortId ? `${edge.sourceNodeId}.${edge.sourcePortId}` : edge.sourceNodeId;
    const dst = edge.targetPortId ? `${edge.targetNodeId}.${edge.targetPortId}` : edge.targetNodeId;
    const lblPart = edge.label ? `, ${formatText(edge.label, true)}` : '';
    if (edge.markerStart === 'socket' && edge.markerEnd === 'lollipop') {
      lines.push(`assembly(${src}, ${dst}${lblPart})`);
    } else if (edge.lineStyle === 'dashed') {
      lines.push(`delegate(${src}, ${dst}${lblPart})`);
    } else if (edge.markerEnd && edge.markerEnd !== 'none') {
      const arrowLbl = edge.label
        ? ` : ${formatText(edge.label, edge.label.includes('//'))}`
        : '';
      lines.push(`${src} -> ${dst}${arrowLbl}`);
    } else {
      lines.push(`connect(${src}, ${dst}${lblPart})`);
    }
  }

  return lines.join('\n');
}
