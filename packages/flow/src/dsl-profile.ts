import type { DslErrorFactory } from './dsl-sequence.js';
import type {
  FlowClassMember,
  FlowClassVisibility,
  FlowEdge,
  FlowGraphConfig,
  FlowGroup,
  FlowLayoutDirection,
  FlowNode,
} from './types.js';

export interface ProfileDslParseHelpers {
  stripComment: (line: string) => string;
  unquote: (raw: string) => string;
  createError: DslErrorFactory;
}

export interface ProfileParseResult {
  title?: string;
  direction: FlowLayoutDirection;
  nodes: FlowNode[];
  edges: FlowEdge[];
  groups: FlowGroup[];
}

export const PROFILE_NODE_TYPES = new Set<string>([
  'uml_profile_metaclass',
  'uml_profile_stereotype',
  'uml_profile_enum',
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

function parseTagProperty(rawLine: string): FlowClassMember {
  let visibility: FlowClassVisibility = '+';
  let rest = rawLine.trim();
  const visCh = rest[0];
  if (visCh === '+' || visCh === '-' || visCh === '#' || visCh === '~') {
    visibility = visCh;
    rest = rest.slice(1).trim();
  }
  const colonIdx = rest.indexOf(':');
  if (colonIdx > 0) {
    const name = rest.slice(0, colonIdx).trim();
    const type = rest.slice(colonIdx + 1).trim();
    return { visibility, name, ...(type ? { type } : {}) };
  }
  return { visibility, name: rest };
}

export function parseProfileDslLines(
  lines: string[],
  startIndex: number,
  helpers: ProfileDslParseHelpers,
  defaultDirection: FlowLayoutDirection = 'TB'
): ProfileParseResult {
  let title: string | undefined;
  let direction: FlowLayoutDirection = defaultDirection;
  const nodes: FlowNode[] = [];
  const nodeById = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];
  const groups: FlowGroup[] = [];
  const groupIds = new Set<string>();
  const usedEdgeIds = new Set<string>();

  let activeGroupId: string | undefined;
  let activeClassNode: FlowNode | null = null;

  const makeProfileNode = (
    id: string,
    label: string,
    kind: 'metaclass' | 'stereotype' | 'enumeration'
  ): FlowNode => {
    const isHoriz = direction === 'LR' || direction === 'RL';
    const node: FlowNode = {
      id,
      label: label || id,
      stereotype: kind,
      type:
        kind === 'metaclass'
          ? 'uml_profile_metaclass'
          : kind === 'enumeration'
            ? 'uml_profile_enum'
            : 'uml_profile_stereotype',
      shape: 'class',
      attributes: [],
      methods: [],
      ...(activeGroupId ? { groupId: activeGroupId } : {}),
      color: kind === 'metaclass' ? '#475569' : kind === 'enumeration' ? '#7c3aed' : '#2563eb',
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
    while (usedEdgeIds.has(`pf_${idx}`)) idx++;
    const id = `pf_${idx}`;
    usedEdgeIds.add(id);
    return id;
  };

  for (let i = startIndex; i < lines.length; i++) {
    const lineNum = i + 1;
    const stripped = helpers.stripComment(lines[i] ?? '').trim();
    if (!stripped) continue;

    if (stripped === '}') {
      if (activeClassNode) {
        activeClassNode = null;
        continue;
      }
      if (activeGroupId) {
        activeGroupId = undefined;
        continue;
      }
      throw helpers.createError('Unexpected closing "}" outside profile block.', lineNum, 1, 'SYNTAX_ERROR');
    }

    if (activeClassNode) {
      const mem = parseTagProperty(stripped);
      if (!mem.name) {
        throw helpers.createError('Profile attribute/tagged value cannot be empty.', lineNum, 1, 'INVALID_MEMBER');
      }
      activeClassNode.attributes = [...(activeClassNode.attributes ?? []), mem];
      continue;
    }

    const titleMatch = /^title\s+(.+)$/i.exec(stripped);
    if (titleMatch) {
      const value = helpers.unquote(titleMatch[1]!.trim());
      if (!value) {
        throw helpers.createError('Profile diagram title cannot be empty.', lineNum, 1, 'SYNTAX_ERROR');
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

    // Profile package container: profile(id, "Label") { | profile id "Label" {
    const profCall = /^profile\s*\(([^)]+)\)\s*\{$/i.exec(stripped);
    const profWord = !profCall
      ? /^profile\s+([A-Za-z0-9_.-]+)(?:\s+("[^"]*"|'[^']*'))?\s*\{$/i.exec(stripped)
      : null;
    if (profCall || profWord) {
      let gid = '';
      let glabel = '';
      if (profCall) {
        const args = splitArgs(profCall[1]!);
        gid = helpers.unquote(args[0] ?? '');
        glabel = args[1] ? helpers.unquote(args[1]) : gid;
      } else if (profWord) {
        gid = profWord[1]!;
        glabel = profWord[2] ? helpers.unquote(profWord[2]) : gid;
      }
      if (!gid || groupIds.has(gid)) {
        throw helpers.createError(`Invalid or duplicate profile container id "${gid}".`, lineNum, 1, 'DUPLICATE_ID');
      }
      groupIds.add(gid);
      groups.push({ id: gid, label: glabel || gid, variant: 'package' });
      activeGroupId = gid;
      continue;
    }

    // Block metaclass / stereotype / enumeration: stereotype id "Label" {
    const blkCall = /^(metaclass|stereotype|enumeration)\s*\(([^)]+)\)\s*\{$/i.exec(stripped);
    const blkWord = !blkCall
      ? /^(metaclass|stereotype|enumeration)\s+([A-Za-z0-9_.-]+)(?:\s+("[^"]*"|'[^']*'))?\s*\{$/i.exec(stripped)
      : null;
    if (blkCall || blkWord) {
      const kw = (blkCall ? blkCall[1]! : blkWord![1]!).toLowerCase() as
        | 'metaclass'
        | 'stereotype'
        | 'enumeration';
      let id = '';
      let label = '';
      if (blkCall) {
        const args = splitArgs(blkCall[2]!);
        id = helpers.unquote(args[0] ?? '');
        label = args[1] ? helpers.unquote(args[1]) : id;
      } else if (blkWord) {
        id = blkWord[2]!;
        label = blkWord[3] ? helpers.unquote(blkWord[3]) : id;
      }
      if (!id || nodeById.has(id)) {
        throw helpers.createError(`Invalid or duplicate ${kw} id "${id}".`, lineNum, 1, 'DUPLICATE_ID');
      }
      activeClassNode = makeProfileNode(id, label || id, kw);
      continue;
    }

    // Single-line metaclass / stereotype / enumeration
    const singleCall = /^(metaclass|stereotype|enumeration)\s*\(([^)]+)\)$/i.exec(stripped);
    const singleWord = !singleCall
      ? /^(metaclass|stereotype|enumeration)\s+([A-Za-z0-9_.-]+)(?:\s+("[^"]*"|'[^']*'))?$/i.exec(stripped)
      : null;
    if (singleCall || singleWord) {
      const kw = (singleCall ? singleCall[1]! : singleWord![1]!).toLowerCase() as
        | 'metaclass'
        | 'stereotype'
        | 'enumeration';
      let id = '';
      let label = '';
      if (singleCall) {
        const args = splitArgs(singleCall[2]!);
        id = helpers.unquote(args[0] ?? '');
        label = args[1] ? helpers.unquote(args[1]) : id;
      } else if (singleWord) {
        id = singleWord[2]!;
        label = singleWord[3] ? helpers.unquote(singleWord[3]) : id;
      }
      if (!id || nodeById.has(id)) {
        throw helpers.createError(`Invalid or duplicate ${kw} id "${id}".`, lineNum, 1, 'DUPLICATE_ID');
      }
      makeProfileNode(id, label || id, kw);
      continue;
    }

    // Function-style relations: extends(st, mc, label?) | generalizes(sub, sup) | apply(target, prof) | reference(a, b, label?)
    const relFnMatch = /^(extends|generalizes|apply|reference)\s*\(([^)]+)\)$/i.exec(stripped);
    if (relFnMatch) {
      const kind = relFnMatch[1]!.toLowerCase();
      const args = splitArgs(relFnMatch[2]!);
      if (args.length < 2) {
        throw helpers.createError(`${kind}() requires source and target ids.`, lineNum, 1, 'INVALID_EDGE');
      }
      const src = helpers.unquote(args[0]!);
      const dst = helpers.unquote(args[1]!);
      const lbl = args[2] ? helpers.unquote(args[2]) : undefined;
      if (!nodeById.has(src)) makeProfileNode(src, src, 'stereotype');
      if (!nodeById.has(dst)) makeProfileNode(dst, dst, kind === 'extends' ? 'metaclass' : 'stereotype');
      edges.push({
        id: nextEdgeId(),
        sourceNodeId: src,
        targetNodeId: dst,
        lineStyle: kind === 'apply' || kind === 'reference' ? 'dashed' : 'solid',
        markerEnd: kind === 'extends' ? 'filledTriangle' : kind === 'generalizes' ? 'openTriangle' : 'openArrow',
        ...(lbl ? { label: lbl } : kind === 'apply' ? { label: '<<apply>>' } : {}),
      });
      continue;
    }

    // Arrow relations:
    //   st --|> mc (solid filledTriangle extension)
    //   st1 -|> st2 (solid openTriangle generalization)
    //   a -.-> b [: label] (dashed openArrow apply/reference)
    const arrowMatch =
      /^([A-Za-z0-9_.-]+)\s*(--\|>|-\|>|-\.->|-->|->)\s*([A-Za-z0-9_.-]+)(?:\s*:\s*(.+))?$/.exec(stripped);
    if (arrowMatch) {
      const src = arrowMatch[1]!;
      const op = arrowMatch[2]!;
      const dst = arrowMatch[3]!;
      const lbl = arrowMatch[4] ? helpers.unquote(arrowMatch[4].trim()) : undefined;
      if (!nodeById.has(src)) makeProfileNode(src, src, 'stereotype');
      if (!nodeById.has(dst)) makeProfileNode(dst, dst, op === '--|>' ? 'metaclass' : 'stereotype');
      edges.push({
        id: nextEdgeId(),
        sourceNodeId: src,
        targetNodeId: dst,
        lineStyle: op === '-.->' ? 'dashed' : 'solid',
        markerEnd: op === '--|>' ? 'filledTriangle' : op === '-|>' ? 'openTriangle' : 'openArrow',
        ...(lbl ? { label: lbl } : {}),
      });
      continue;
    }

    throw helpers.createError(`Unrecognized profile statement "${stripped}".`, lineNum, 1, 'SYNTAX_ERROR');
  }

  if (activeClassNode) {
    throw helpers.createError('Unclosed stereotype/metaclass block (missing "}").', lines.length, 1, 'SYNTAX_ERROR');
  }
  if (activeGroupId) {
    throw helpers.createError('Unclosed profile block (missing "}").', lines.length, 1, 'SYNTAX_ERROR');
  }

  if (nodes.length === 0) {
    throw helpers.createError(
      'Profile diagram must define at least one metaclass or stereotype.',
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

export function serializeProfileDsl(
  config: FlowGraphConfig,
  includeHeader: boolean,
  formatText: (text: string, forceQuote?: boolean) => string
): string {
  const lines: string[] = [];
  if (includeHeader) {
    lines.push(`profile ${config.direction ?? 'TB'}`);
  }
  if (config.title) {
    lines.push(`title ${formatText(config.title, true)}`);
  }

  const emittedNodes = new Set<string>();
  const emitNode = (node: FlowNode, indent: string): void => {
    emittedNodes.add(node.id);
    const kw =
      node.type === 'uml_profile_metaclass' || node.stereotype === 'metaclass'
        ? 'metaclass'
        : node.type === 'uml_profile_enum' || node.stereotype === 'enumeration'
          ? 'enumeration'
          : 'stereotype';
    const attrs = node.attributes ?? [];
    if (attrs.length > 0) {
      lines.push(`${indent}${kw}(${node.id}, ${formatText(node.label, true)}) {`);
      for (const a of attrs) {
        const typePart = a.type ? `: ${a.type}` : '';
        lines.push(`${indent}  ${a.visibility ?? '+'} ${a.name}${typePart}`);
      }
      lines.push(`${indent}}`);
    } else {
      lines.push(`${indent}${kw}(${node.id}, ${formatText(node.label, true)})`);
    }
  };

  for (const grp of config.groups ?? []) {
    lines.push(`profile(${grp.id}, ${formatText(grp.label, true)}) {`);
    for (const node of config.nodes) {
      if (node.groupId === grp.id && !emittedNodes.has(node.id)) {
        emitNode(node, '  ');
      }
    }
    lines.push('}');
  }
  for (const node of config.nodes) {
    if (!emittedNodes.has(node.id)) {
      emitNode(node, '');
    }
  }

  for (const edge of config.edges) {
    const op =
      edge.markerEnd === 'filledTriangle'
        ? '--|>'
        : edge.markerEnd === 'openTriangle'
          ? '-|>'
          : edge.lineStyle === 'dashed'
            ? '-.->'
            : '->';
    const lbl = edge.label ? ` : ${edge.label}` : '';
    lines.push(`${edge.sourceNodeId} ${op} ${edge.targetNodeId}${lbl}`);
  }

  return lines.join('\n');
}
