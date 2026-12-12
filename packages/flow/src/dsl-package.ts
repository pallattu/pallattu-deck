import type { DslErrorFactory } from './dsl-sequence.js';
import type {
  FlowEdge,
  FlowGraphConfig,
  FlowGroup,
  FlowLayoutDirection,
  FlowNode,
} from './types.js';

export interface PackageDslParseHelpers {
  stripComment: (line: string) => string;
  unquote: (raw: string) => string;
  createError: DslErrorFactory;
}

export interface PackageParseResult {
  title?: string;
  direction: FlowLayoutDirection;
  nodes: FlowNode[];
  edges: FlowEdge[];
  groups: FlowGroup[];
}

export const PACKAGE_NODE_TYPES = new Set<string>(['uml_package', 'uml_package_item']);

const VISIBILITY_SET = new Set(['+', '-', '#', '~']);
const PACKAGE_PALETTE = ['#2563eb', '#0d9488', '#7c3aed', '#d97706'];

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
    throw createError('Unclosed string literal in package arguments.', lineNum, 1, 'UNCLOSED_STRING');
  }

  parts.push(unquote(current.trim()));
  return parts;
}

function validatePkgId(id: string, lineNum: number, createError: DslErrorFactory): void {
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(id)) {
    throw createError(`Invalid package identifier "${id}".`, lineNum, 1, 'INVALID_PACKAGE_ID');
  }
}

function formatVisibilityLabel(label: string, vis: string | undefined): string {
  if (!vis) return label;
  const t = vis.trim();
  if (!VISIBILITY_SET.has(t)) return label;
  return `${t} ${label}`;
}

export function parsePackageDslLines(
  lines: string[],
  startIndex: number,
  helpers: PackageDslParseHelpers,
  defaultDirection: FlowLayoutDirection = 'LR'
): PackageParseResult {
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
        throw helpers.createError('Unexpected closing "}" outside any package container.', lineNum, 1, 'UNEXPECTED_CLOSE');
      }
      groupStack.pop();
      continue;
    }

    const titleMatch = /^title\s+(.+)$/i.exec(stripped);
    if (titleMatch) {
      const value = helpers.unquote(titleMatch[1]!.trim());
      if (!value) {
        throw helpers.createError('Package diagram title cannot be empty.', lineNum, 1, 'INVALID_PACKAGE_TITLE');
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

    const containerMatch = /^(package|namespace)\s*\((.*)\)\s*\{$/i.exec(stripped);
    if (containerMatch) {
      const args = splitCallArgs(containerMatch[2]!, lineNum, helpers.unquote, helpers.createError);
      const id = args[0]?.trim() ?? '';
      if (!id) {
        throw helpers.createError(`${containerMatch[1]}() requires a package id.`, lineNum, 1, 'MISSING_PACKAGE_ARG');
      }
      validatePkgId(id, lineNum, helpers.createError);
      if (seenGroupIds.has(id) || seenNodeIds.has(id)) {
        throw helpers.createError(`Duplicate package identifier "${id}".`, lineNum, 1, 'DUPLICATE_PACKAGE_ID');
      }
      seenGroupIds.add(id);
      const rawLabel = args[1]?.trim() ? args[1] : id;
      const vis = args[2]?.trim();
      if (vis && !VISIBILITY_SET.has(vis)) {
        throw helpers.createError(`Invalid package visibility "${args[2]}". Expected +, -, #, or ~.`, lineNum, 1, 'INVALID_VISIBILITY');
      }
      const parentGroup = groupStack[groupStack.length - 1];
      groups.push({
        id,
        label: formatVisibilityLabel(rawLabel, vis),
        variant: 'package',
        ...(parentGroup ? { parentGroupId: parentGroup.id } : {}),
        color: PACKAGE_PALETTE[groups.length % PACKAGE_PALETTE.length],
        padding: 24,
      });
      groupStack.push({ id, openLine: lineNum });
      continue;
    }

    const arrowMatch =
      /^([A-Za-z_][A-Za-z0-9_-]*)\s*(-\.->|-->)(?:\|([^|]+)\|)?\s*([A-Za-z_][A-Za-z0-9_-]*)(?:\s*:\s*(.+))?$/.exec(
        stripped
      );
    if (arrowMatch) {
      const src = arrowMatch[1]!;
      const to = arrowMatch[4]!;
      const pipeLabel = arrowMatch[3] ? helpers.unquote(arrowMatch[3].trim()) : undefined;
      const colonLabel = arrowMatch[5] ? helpers.unquote(arrowMatch[5].trim()) : undefined;
      const label = pipeLabel ?? colonLabel ?? '<<use>>';
      const edge: FlowEdge = {
        id: `pkg_e${edgeSeq++}`,
        sourceNodeId: src,
        targetNodeId: to,
        label,
        routing: 'orthogonal',
        lineStyle: 'dashed',
        markerEnd: 'openArrow',
        data: { kind: 'depends' },
      };
      edges.push(edge);
      edgeLines.push({ edge, lineNum });
      continue;
    }

    const callMatch = /^([A-Za-z_][A-Za-z0-9_]*)\s*\((.*)\)$/.exec(stripped);
    if (!callMatch) {
      throw helpers.createError(`Unrecognized package statement "${stripped}".`, lineNum, 1, 'SYNTAX_ERROR');
    }

    const fnName = callMatch[1]!.toLowerCase();
    const args = splitCallArgs(callMatch[2]!, lineNum, helpers.unquote, helpers.createError);

    if (fnName === 'package' || fnName === 'element' || fnName === 'module') {
      const id = args[0]?.trim() ?? '';
      if (!id) {
        throw helpers.createError(`${fnName}() requires an element id.`, lineNum, 1, 'MISSING_PACKAGE_ARG');
      }
      validatePkgId(id, lineNum, helpers.createError);
      if (seenNodeIds.has(id) || seenGroupIds.has(id)) {
        throw helpers.createError(`Duplicate package identifier "${id}".`, lineNum, 1, 'DUPLICATE_PACKAGE_ID');
      }
      seenNodeIds.add(id);

      const rawLabel = args[1]?.trim() ? args[1] : id;
      const arg2 = args[2]?.trim();
      const hasVis = arg2 ? VISIBILITY_SET.has(arg2) : false;
      const label = formatVisibilityLabel(rawLabel, hasVis ? arg2 : undefined);
      const thirdMeta = hasVis ? args[3] || undefined : args[2] || undefined;
      const activeGroup = groupStack[groupStack.length - 1];

      if (fnName === 'package') {
        nodes.push({
          id,
          label,
          ...(thirdMeta ? { subtitle: thirdMeta } : {}),
          shape: 'package',
          type: 'uml_package',
          color: '#2563eb',
          x: 0,
          y: 0,
          width: 204,
          height: 88,
          ...(activeGroup ? { groupId: activeGroup.id } : {}),
        });
      } else {
        nodes.push({
          id,
          label,
          ...(thirdMeta ? { stereotype: thirdMeta } : {}),
          shape: 'rect',
          type: 'uml_package_item',
          color: '#0d9488',
          x: 0,
          y: 0,
          width: 190,
          height: thirdMeta ? 80 : 72,
          ...(activeGroup ? { groupId: activeGroup.id } : {}),
        });
      }
      continue;
    }

    if (fnName === 'import' || fnName === 'access' || fnName === 'merge' || fnName === 'depends') {
      const src = args[0]?.trim() ?? '';
      const dst = args[1]?.trim() ?? '';
      if (!src || !dst) {
        throw helpers.createError(`${fnName}() requires source and target ids.`, lineNum, 1, 'MISSING_PACKAGE_ARG');
      }
      validatePkgId(src, lineNum, helpers.createError);
      validatePkgId(dst, lineNum, helpers.createError);
      const defaultStereo = fnName === 'depends' ? '<<use>>' : `<<${fnName}>>`;
      const label = args[2]?.trim() ? args[2] : defaultStereo;
      const edge: FlowEdge = {
        id: `pkg_e${edgeSeq++}`,
        sourceNodeId: src,
        targetNodeId: dst,
        label,
        routing: 'orthogonal',
        lineStyle: 'dashed',
        markerEnd: 'openArrow',
        data: { kind: fnName },
      };
      edges.push(edge);
      edgeLines.push({ edge, lineNum });
      continue;
    }

    throw helpers.createError(`Unsupported package directive "${callMatch[1]!}".`, lineNum, 1, 'UNKNOWN_PACKAGE_DIRECTIVE');
  }

  if (groupStack.length > 0) {
    const unclosed = groupStack[groupStack.length - 1]!;
    throw helpers.createError(`Unclosed package container "${unclosed.id}".`, unclosed.openLine, 1, 'UNCLOSED_BLOCK');
  }

  for (const { edge, lineNum } of edgeLines) {
    if (!seenNodeIds.has(edge.sourceNodeId)) {
      throw helpers.createError(
        `Dependency "${edge.id}" references unknown source package node "${edge.sourceNodeId}".`,
        lineNum,
        1,
        'UNKNOWN_PACKAGE_NODE'
      );
    }
    if (!seenNodeIds.has(edge.targetNodeId)) {
      throw helpers.createError(
        `Dependency "${edge.id}" references unknown target package node "${edge.targetNodeId}".`,
        lineNum,
        1,
        'UNKNOWN_PACKAGE_NODE'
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

function splitVisibilityPrefix(rawLabel: string): { vis?: string; label: string } {
  const m = /^([+\-#~])\s+(.+)$/.exec(rawLabel);
  if (m) return { vis: m[1]!, label: m[2]! };
  return { label: rawLabel };
}

function serializePackageLeafNode(
  node: FlowNode,
  indent: string,
  formatText: (text: string, forceQuote?: boolean) => string
): string {
  const { vis, label } = splitVisibilityPrefix(node.label);
  const args: string[] = [node.id, formatText(label, true)];
  if (node.type === 'uml_package_item' || node.shape !== 'package') {
    if (vis) args.push(vis);
    if (node.stereotype) {
      if (!vis) args.push('"+"');
      args.push(formatText(node.stereotype, true));
    }
    return `${indent}element(${args.join(', ')})`;
  }
  if (vis) args.push(vis);
  if (node.subtitle) {
    if (!vis) args.push('"+"');
    args.push(formatText(node.subtitle, true));
  }
  return `${indent}package(${args.join(', ')})`;
}

export function serializePackageDsl(
  config: FlowGraphConfig,
  includeHeader: boolean,
  formatText: (text: string, forceQuote?: boolean) => string
): string {
  const lines: string[] = [];
  if (includeHeader) lines.push(`package ${config.direction ?? 'LR'}`);
  if (config.title) lines.push(`title ${formatText(config.title, true)}`);

  const groups = config.groups ?? [];
  const emittedNodeIds = new Set<string>();
  const emittedGroupIds = new Set<string>();

  const emitGroup = (group: FlowGroup, indent: string): void => {
    if (emittedGroupIds.has(group.id)) return;
    emittedGroupIds.add(group.id);
    const { vis, label } = splitVisibilityPrefix(group.label);
    const gArgs: string[] = [group.id, formatText(label, true)];
    if (vis) gArgs.push(vis);
    lines.push(`${indent}package(${gArgs.join(', ')}) {`);

    for (const member of config.nodes.filter((n) => n.groupId === group.id)) {
      emittedNodeIds.add(member.id);
      lines.push(serializePackageLeafNode(member, `${indent}  `, formatText));
    }
    for (const child of groups.filter((g) => g.parentGroupId === group.id)) {
      emitGroup(child, `${indent}  `);
    }
    lines.push(`${indent}}`);
  };

  for (const group of groups.filter((g) => !g.parentGroupId)) {
    emitGroup(group, '');
  }
  for (const group of groups) {
    if (!emittedGroupIds.has(group.id)) emitGroup(group, '');
  }

  for (const node of config.nodes) {
    if (!emittedNodeIds.has(node.id)) {
      lines.push(serializePackageLeafNode(node, '', formatText));
    }
  }

  for (const edge of config.edges) {
    const rawKind = edge.data?.['kind'];
    const fnName =
      rawKind === 'import' || edge.label === '<<import>>'
        ? 'import'
        : rawKind === 'access' || edge.label === '<<access>>'
          ? 'access'
          : rawKind === 'merge' || edge.label === '<<merge>>'
            ? 'merge'
            : 'depends';
    const args: string[] = [edge.sourceNodeId, edge.targetNodeId];
    const defaultLabel = fnName === 'depends' ? '<<use>>' : `<<${fnName}>>`;
    if (edge.label && edge.label !== defaultLabel) {
      args.push(formatText(edge.label, true));
    }
    lines.push(`${fnName}(${args.join(', ')})`);
  }

  return lines.join('\n');
}
