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

export interface InteractionDslParseHelpers {
  stripComment: (line: string) => string;
  unquote: (raw: string) => string;
  createError: DslErrorFactory;
}

export interface InteractionParseResult {
  title?: string;
  direction: FlowLayoutDirection;
  layoutMode?: FlowLayoutMode;
  nodes: FlowNode[];
  edges: FlowEdge[];
  groups: FlowGroup[];
}

export const INTERACTION_NODE_TYPES = new Set<string>([
  'uml_interaction_frame',
  'uml_interaction_ref',
  'uml_interaction_decision',
  'uml_interaction_merge',
  'uml_interaction_fork',
  'uml_interaction_join',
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

export function parseInteractionDslLines(
  lines: string[],
  startIndex: number,
  helpers: InteractionDslParseHelpers,
  defaultDirection: FlowLayoutDirection = 'TB'
): InteractionParseResult {
  let title: string | undefined;
  let direction: FlowLayoutDirection = defaultDirection;
  let layoutMode: FlowLayoutMode | undefined;
  const nodes: FlowNode[] = [];
  const nodeById = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];
  const groups: FlowGroup[] = [];
  const groupIds = new Set<string>();
  const usedEdgeIds = new Set<string>();

  let currentGroupId: string | undefined;
  let currentFrame: FlowNode | null = null;

  const buildControlNode = (
    id: string,
    kind: 'initial' | 'final' | 'flow_final' | 'decision' | 'merge' | 'fork' | 'join',
    label?: string
  ): FlowNode => {
    const isHoriz = direction === 'LR' || direction === 'RL';
    let shape: FlowNodeShape = 'circle';
    let type = 'activity_initial';
    let width = 40;
    let height = 40;
    let color = '#0f172a';
    let defaultLabel = 'Initial';

    if (kind === 'final') {
      type = 'activity_final';
      width = 44;
      height = 44;
      defaultLabel = 'Final';
    } else if (kind === 'flow_final') {
      type = 'activity_flow_final';
      width = 44;
      height = 44;
      color = '#64748b';
      defaultLabel = 'Flow Final';
    } else if (kind === 'decision' || kind === 'merge') {
      shape = 'diamond';
      type = kind === 'decision' ? 'uml_interaction_decision' : 'uml_interaction_merge';
      width = 132;
      height = 76;
      color = kind === 'decision' ? '#d97706' : '#7c3aed';
      defaultLabel = kind === 'decision' ? 'Decision' : 'Merge';
    } else if (kind === 'fork' || kind === 'join') {
      shape = 'syncBar';
      type = kind === 'fork' ? 'uml_interaction_fork' : 'uml_interaction_join';
      width = isHoriz ? 12 : 124;
      height = isHoriz ? 96 : 12;
      color = '#0f172a';
      defaultLabel = kind === 'fork' ? 'Fork' : 'Join';
    }

    return {
      id,
      label: label && label.trim().length > 0 ? label.trim() : defaultLabel,
      type,
      shape,
      color,
      ...(currentGroupId ? { groupId: currentGroupId } : {}),
      x: 0,
      y: 0,
      width,
      height,
      ports: [
        { id: 'in', direction: 'in', side: isHoriz ? 'left' : 'top' },
        { id: 'out', direction: 'out', side: isHoriz ? 'right' : 'bottom' },
      ],
    };
  };

  const addFrameNode = (
    id: string,
    tag: 'sd' | 'ref',
    label: string,
    linesList?: string[]
  ): FlowNode => {
    const isHoriz = direction === 'LR' || direction === 'RL';
    const node: FlowNode = {
      id,
      label: label || id,
      stereotype: tag,
      type: tag === 'ref' ? 'uml_interaction_ref' : 'uml_interaction_frame',
      shape: 'interactionFrame',
      color: tag === 'ref' ? '#0d9488' : '#2563eb',
      ...(linesList && linesList.length > 0 ? { interactionLines: linesList } : {}),
      ...(currentGroupId ? { groupId: currentGroupId } : {}),
      x: 0,
      y: 0,
      ports: [
        { id: 'in', direction: 'in', side: isHoriz ? 'left' : 'top' },
        { id: 'out', direction: 'out', side: isHoriz ? 'right' : 'bottom' },
      ],
    };
    nodes.push(node);
    nodeById.set(id, node);
    return node;
  };

  const nextEdgeId = (): string => {
    let idx = edges.length + 1;
    while (usedEdgeIds.has(`ie_${idx}`)) idx++;
    const id = `ie_${idx}`;
    usedEdgeIds.add(id);
    return id;
  };

  for (let i = startIndex; i < lines.length; i++) {
    const lineNum = i + 1;
    const stripped = helpers.stripComment(lines[i] ?? '').trim();
    if (!stripped) continue;

    if (currentFrame) {
      if (stripped === '}') {
        currentFrame = null;
        continue;
      }
      currentFrame.interactionLines = [...(currentFrame.interactionLines ?? []), stripped];
      continue;
    }

    if (stripped === '}') {
      if (!currentGroupId) {
        throw helpers.createError('Unexpected closing "}" outside partition.', lineNum, 1, 'SYNTAX_ERROR');
      }
      currentGroupId = undefined;
      continue;
    }

    const titleMatch = /^title\s+(.+)$/i.exec(stripped);
    if (titleMatch) {
      const value = helpers.unquote(titleMatch[1]!.trim());
      if (!value) {
        throw helpers.createError('Interaction overview title cannot be empty.', lineNum, 1, 'SYNTAX_ERROR');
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

    // Partition / swimlane
    const partCall = /^(?:partition|lane)\s*\(([^)]+)\)\s*\{$/i.exec(stripped);
    const partWord = !partCall
      ? /^(?:partition|lane)\s+([A-Za-z0-9_.-]+)(?:\s+("[^"]*"|'[^']*'))?\s*\{$/i.exec(stripped)
      : null;
    if (partCall || partWord) {
      let gid = '';
      let glabel = '';
      if (partCall) {
        const args = splitArgs(partCall[1]!);
        gid = helpers.unquote(args[0] ?? '');
        glabel = args[1] ? helpers.unquote(args[1]) : gid;
      } else if (partWord) {
        gid = partWord[1]!;
        glabel = partWord[2] ? helpers.unquote(partWord[2]) : gid;
      }
      if (!gid || groupIds.has(gid)) {
        throw helpers.createError(`Invalid or duplicate partition id "${gid}".`, lineNum, 1, 'DUPLICATE_ID');
      }
      groupIds.add(gid);
      groups.push({ id: gid, label: glabel || gid });
      currentGroupId = gid;
      layoutMode = 'swimlane';
      continue;
    }

    // Block frame: sd id "Title" {  OR  ref id "Title" {  OR  interaction_frame id "Title" {
    const frameBlockMatch =
      /^(sd|ref|frame|interaction_frame)\s+([A-Za-z0-9_.-]+)(?:\s+("[^"]*"|'[^']*'))?\s*\{$/i.exec(
        stripped
      );
    if (frameBlockMatch) {
      const tagKw = frameBlockMatch[1]!.toLowerCase();
      const id = frameBlockMatch[2]!;
      const label = frameBlockMatch[3] ? helpers.unquote(frameBlockMatch[3]) : id;
      if (nodeById.has(id)) {
        throw helpers.createError(`Duplicate interaction node id "${id}".`, lineNum, 1, 'DUPLICATE_ID');
      }
      currentFrame = addFrameNode(id, tagKw === 'ref' ? 'ref' : 'sd', label, []);
      continue;
    }

    // Single-line sd/ref: sd(id, "Title", "line1; line2") or ref id "Title" ["line1; line2"]
    const frameCallMatch = /^(sd|ref|frame|interaction_frame)\s*\(([^)]+)\)$/i.exec(stripped);
    const frameWordMatch = !frameCallMatch
      ? /^(sd|ref|frame|interaction_frame)\s+([A-Za-z0-9_.-]+)\s+("[^"]*"|'[^']*')(?:\s+("[^"]*"|'[^']*'))?$/i.exec(
          stripped
        )
      : null;
    if (frameCallMatch || frameWordMatch) {
      const tagKw = (frameCallMatch ? frameCallMatch[1]! : frameWordMatch![1]!).toLowerCase();
      let id = '';
      let label = '';
      let inlineBody = '';
      if (frameCallMatch) {
        const args = splitArgs(frameCallMatch[2]!);
        id = helpers.unquote(args[0] ?? '');
        label = args[1] ? helpers.unquote(args[1]) : id;
        inlineBody = args[2] ? helpers.unquote(args[2]) : '';
      } else {
        id = frameWordMatch![2]!;
        label = helpers.unquote(frameWordMatch![3]!);
        inlineBody = frameWordMatch![4] ? helpers.unquote(frameWordMatch![4]) : '';
      }
      if (!id || nodeById.has(id)) {
        throw helpers.createError(`Invalid or duplicate interaction frame id "${id}".`, lineNum, 1, 'DUPLICATE_ID');
      }
      const lineItems = inlineBody
        ? inlineBody
            .split(';')
            .map((s) => s.trim())
            .filter((s) => s.length > 0)
        : undefined;
      addFrameNode(id, tagKw === 'ref' ? 'ref' : 'sd', label, lineItems);
      continue;
    }

    // Control nodes: initial / final / flow_final / decision / merge / fork / join
    const ctrlCallMatch = /^(initial|final|flow_final|decision|merge|fork|join)\s*\(([^)]*)\)$/i.exec(stripped);
    const ctrlWordMatch = !ctrlCallMatch
      ? /^(initial|final|flow_final|decision|merge|fork|join)(?:\s+([A-Za-z0-9_.-]+))?(?:\s+("[^"]*"|'[^']*'))?$/i.exec(
          stripped
        )
      : null;
    if (ctrlCallMatch || ctrlWordMatch) {
      const kind = (ctrlCallMatch ? ctrlCallMatch[1]! : ctrlWordMatch![1]!).toLowerCase() as
        | 'initial'
        | 'final'
        | 'flow_final'
        | 'decision'
        | 'merge'
        | 'fork'
        | 'join';
      let id = '';
      let label: string | undefined;
      if (ctrlCallMatch) {
        const args = splitArgs(ctrlCallMatch[2]!);
        id = args[0] ? helpers.unquote(args[0]) : kind === 'initial' ? '__initial__' : `__${kind}__`;
        label = args[1] ? helpers.unquote(args[1]) : undefined;
      } else {
        id = ctrlWordMatch![2] ?? (kind === 'initial' ? '__initial__' : `__${kind}__`);
        label = ctrlWordMatch![3] ? helpers.unquote(ctrlWordMatch![3]) : undefined;
      }
      if (nodeById.has(id)) {
        throw helpers.createError(`Duplicate interaction control id "${id}".`, lineNum, 1, 'DUPLICATE_ID');
      }
      const node = buildControlNode(id, kind, label);
      nodes.push(node);
      nodeById.set(id, node);
      continue;
    }

    // Edges: flow(src, dst, label?) | src -> dst [: [guard]] | src -.-> dst [: label]
    const fnFlowMatch = /^flow\s*\(([^)]+)\)$/i.exec(stripped);
    const arrowMatch = !fnFlowMatch
      ? /^([A-Za-z0-9_.-]+)\s*(-\.->|-->|->)\s*([A-Za-z0-9_.-]+)(?:\s*:\s*(.+))?$/.exec(stripped)
      : null;
    if (fnFlowMatch || arrowMatch) {
      let src = '';
      let dst = '';
      let lbl: string | undefined;
      let isDashed = false;
      if (fnFlowMatch) {
        const args = splitArgs(fnFlowMatch[1]!);
        if (args.length < 2) {
          throw helpers.createError('flow() requires source and target node ids.', lineNum, 1, 'INVALID_EDGE');
        }
        src = helpers.unquote(args[0]!);
        dst = helpers.unquote(args[1]!);
        lbl = args[2] ? helpers.unquote(args[2]) : undefined;
      } else {
        src = arrowMatch![1]!;
        isDashed = arrowMatch![2] === '-.->';
        dst = arrowMatch![3]!;
        lbl = arrowMatch![4] ? helpers.unquote(arrowMatch![4].trim()) : undefined;
      }
      if (!nodeById.has(src)) {
        addFrameNode(src, 'ref', src);
      }
      if (!nodeById.has(dst)) {
        addFrameNode(dst, 'ref', dst);
      }
      edges.push({
        id: nextEdgeId(),
        sourceNodeId: src,
        targetNodeId: dst,
        lineStyle: isDashed ? 'dashed' : 'solid',
        markerEnd: 'openArrow',
        ...(lbl ? { label: lbl } : {}),
      });
      continue;
    }

    throw helpers.createError(`Unrecognized interaction overview statement "${stripped}".`, lineNum, 1, 'SYNTAX_ERROR');
  }

  if (currentFrame) {
    throw helpers.createError('Unclosed interaction frame block (missing "}").', lines.length, 1, 'SYNTAX_ERROR');
  }
  if (currentGroupId) {
    throw helpers.createError('Unclosed partition block (missing "}").', lines.length, 1, 'SYNTAX_ERROR');
  }
  if (nodes.length === 0) {
    throw helpers.createError(
      'Interaction overview diagram must define at least one frame or control node.',
      lines.length,
      1,
      'INVALID_GRAPH'
    );
  }

  return {
    ...(title ? { title } : {}),
    direction,
    ...(layoutMode ? { layoutMode } : {}),
    nodes,
    edges,
    groups,
  };
}

export function serializeInteractionDsl(
  config: FlowGraphConfig,
  includeHeader: boolean,
  formatText: (text: string, forceQuote?: boolean) => string
): string {
  const lines: string[] = [];
  if (includeHeader) {
    lines.push(`interaction ${config.direction ?? 'TB'}`);
  }
  if (config.title) {
    lines.push(`title ${formatText(config.title, true)}`);
  }

  const emittedNodes = new Set<string>();
  const emitNode = (node: FlowNode, indent = ''): void => {
    emittedNodes.add(node.id);
    if (node.shape === 'interactionFrame') {
      const tag = node.stereotype === 'ref' ? 'ref' : 'sd';
      const frameLines = node.interactionLines ?? [];
      if (frameLines.length > 0) {
        lines.push(`${indent}${tag} ${node.id} ${formatText(node.label, true)} {`);
        for (const l of frameLines) {
          lines.push(`${indent}  ${l}`);
        }
        lines.push(`${indent}}`);
      } else {
        lines.push(`${indent}${tag}(${node.id}, ${formatText(node.label, true)})`);
      }
      return;
    }
    const kind =
      node.type === 'activity_initial'
        ? 'initial'
        : node.type === 'activity_final'
          ? 'final'
          : node.type === 'activity_flow_final'
            ? 'flow_final'
            : node.type === 'uml_interaction_decision'
              ? 'decision'
              : node.type === 'uml_interaction_merge'
                ? 'merge'
                : node.type === 'uml_interaction_fork'
                  ? 'fork'
                  : 'join';
    lines.push(`${indent}${kind}(${node.id}, ${formatText(node.label, true)})`);
  };

  for (const grp of config.groups ?? []) {
    lines.push(`partition(${grp.id}, ${formatText(grp.label, true)}) {`);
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
    const op = edge.lineStyle === 'dashed' ? '-.->' : '->';
    const lbl = edge.label ? ` : ${edge.label}` : '';
    lines.push(`${edge.sourceNodeId} ${op} ${edge.targetNodeId}${lbl}`);
  }

  return lines.join('\n');
}
