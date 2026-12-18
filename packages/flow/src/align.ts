import { DEFAULT_FLOW_NODE_HEIGHT, DEFAULT_FLOW_NODE_WIDTH, resolveNodeSize } from './shapes.js';
import type { FlowNode, FlowRect } from './types.js';

export type FlowAlignCommand = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';
export type FlowDistributeAxis = 'horizontal' | 'vertical';
export type FlowMatchSizeMode = 'width' | 'height' | 'both';

export interface FlowGeometryTransformOptions {
  snapToGrid?: boolean;
  gridSize?: number;
  minWidth?: number;
  minHeight?: number;
}

export interface FlowGeometryTransformResult {
  nodes: FlowNode[];
  changedIds: string[];
  skippedLockedIds: string[];
  previewRects: FlowRect[];
}

function snapValue(v: number, snapToGrid: boolean, gridSize: number): number {
  if (!snapToGrid || gridSize <= 1) return Math.round(v);
  return Math.round(v / gridSize) * gridSize;
}

function getBox(node: FlowNode): { x: number; y: number; width: number; height: number } {
  const { width, height } = resolveNodeSize(
    node,
    DEFAULT_FLOW_NODE_WIDTH,
    DEFAULT_FLOW_NODE_HEIGHT
  );
  return { x: node.x, y: node.y, width, height };
}

/** Aligns unlocked selected nodes along left/center/right/top/middle/bottom using resolved dimensions. */
export function computeAlignedNodes(
  nodes: readonly FlowNode[],
  selectedIds: ReadonlySet<string>,
  command: FlowAlignCommand,
  opts: FlowGeometryTransformOptions = {}
): FlowGeometryTransformResult {
  const snapToGrid = opts.snapToGrid ?? true;
  const gridSize = Math.max(4, opts.gridSize ?? 16);

  const selected = nodes.filter((n) => selectedIds.has(n.id));
  const unlocked = selected.filter((n) => !n.locked);
  const skippedLockedIds = selected.filter((n) => n.locked).map((n) => n.id);

  if (unlocked.length < 2) {
    return { nodes: [...nodes], changedIds: [], skippedLockedIds, previewRects: [] };
  }

  // Use all selected bounds (so unlocked nodes align cleanly even alongside a locked anchor)
  const boxes = selected.map((n) => ({ node: n, box: getBox(n) }));
  const minX = Math.min(...boxes.map((b) => b.box.x));
  const minY = Math.min(...boxes.map((b) => b.box.y));
  const maxX = Math.max(...boxes.map((b) => b.box.x + b.box.width));
  const maxY = Math.max(...boxes.map((b) => b.box.y + b.box.height));
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  const updates = new Map<string, { x: number; y: number }>();
  const previewRects: FlowRect[] = [];
  const changedIds: string[] = [];

  for (const n of unlocked) {
    const b = getBox(n);
    let nx = n.x;
    let ny = n.y;
    if (command === 'left') nx = minX;
    else if (command === 'centerX') nx = midX - b.width / 2;
    else if (command === 'right') nx = maxX - b.width;
    else if (command === 'top') ny = minY;
    else if (command === 'centerY') ny = midY - b.height / 2;
    else if (command === 'bottom') ny = maxY - b.height;

    nx = snapValue(nx, snapToGrid, gridSize);
    ny = snapValue(ny, snapToGrid, gridSize);
    updates.set(n.id, { x: nx, y: ny });
    previewRects.push({ x: nx, y: ny, width: b.width, height: b.height });
    if (nx !== n.x || ny !== n.y) changedIds.push(n.id);
  }

  const nextNodes = nodes.map((n) => {
    const up = updates.get(n.id);
    return up ? { ...n, x: up.x, y: up.y } : n;
  });

  return { nodes: nextNodes, changedIds, skippedLockedIds, previewRects };
}

/** Distributes 3+ unlocked selected nodes with equal gaps between outer edges along horizontal or vertical axis. */
export function computeDistributedNodes(
  nodes: readonly FlowNode[],
  selectedIds: ReadonlySet<string>,
  axis: FlowDistributeAxis,
  opts: FlowGeometryTransformOptions = {}
): FlowGeometryTransformResult {
  const snapToGrid = opts.snapToGrid ?? true;
  const gridSize = Math.max(4, opts.gridSize ?? 16);

  const selected = nodes.filter((n) => selectedIds.has(n.id));
  const unlocked = selected.filter((n) => !n.locked);
  const skippedLockedIds = selected.filter((n) => n.locked).map((n) => n.id);

  if (unlocked.length < 3) {
    return { nodes: [...nodes], changedIds: [], skippedLockedIds, previewRects: [] };
  }

  const ordered = unlocked
    .map((n) => ({ node: n, box: getBox(n) }))
    .sort((a, b) =>
      axis === 'horizontal' ? a.box.x - b.box.x : a.box.y - b.box.y
    );

  const first = ordered[0]!;
  const last = ordered[ordered.length - 1]!;
  const totalSpan =
    axis === 'horizontal'
      ? last.box.x + last.box.width - first.box.x
      : last.box.y + last.box.height - first.box.y;
  const totalSizes = ordered.reduce(
    (sum, item) => sum + (axis === 'horizontal' ? item.box.width : item.box.height),
    0
  );
  const gap = (totalSpan - totalSizes) / (ordered.length - 1);

  const updates = new Map<string, { x: number; y: number }>();
  const previewRects: FlowRect[] = [];
  const changedIds: string[] = [];

  let cursor = axis === 'horizontal' ? first.box.x : first.box.y;
  for (let i = 0; i < ordered.length; i++) {
    const item = ordered[i]!;
    let nx = item.box.x;
    let ny = item.box.y;
    if (i > 0 && i < ordered.length - 1) {
      if (axis === 'horizontal') {
        nx = snapValue(cursor, snapToGrid, gridSize);
      } else {
        ny = snapValue(cursor, snapToGrid, gridSize);
      }
    }
    updates.set(item.node.id, { x: nx, y: ny });
    previewRects.push({ x: nx, y: ny, width: item.box.width, height: item.box.height });
    if (nx !== item.node.x || ny !== item.node.y) changedIds.push(item.node.id);
    cursor += (axis === 'horizontal' ? item.box.width : item.box.height) + gap;
  }

  const nextNodes = nodes.map((n) => {
    const up = updates.get(n.id);
    return up ? { ...n, x: up.x, y: up.y } : n;
  });

  return { nodes: nextNodes, changedIds, skippedLockedIds, previewRects };
}

/** Matches width, height, or both across unlocked selected nodes using the reference anchor size. */
export function computeMatchedSizeNodes(
  nodes: readonly FlowNode[],
  selectedIds: ReadonlySet<string>,
  mode: FlowMatchSizeMode,
  opts: FlowGeometryTransformOptions & { referenceNodeId?: string } = {}
): FlowGeometryTransformResult {
  const snapToGrid = opts.snapToGrid ?? true;
  const gridSize = Math.max(4, opts.gridSize ?? 16);
  const minWidth = opts.minWidth ?? 64;
  const minHeight = opts.minHeight ?? 40;

  const selected = nodes.filter((n) => selectedIds.has(n.id));
  const unlocked = selected.filter((n) => !n.locked);
  const skippedLockedIds = selected.filter((n) => n.locked).map((n) => n.id);

  if (unlocked.length < 2) {
    return { nodes: [...nodes], changedIds: [], skippedLockedIds, previewRects: [] };
  }

  const refNode =
    (opts.referenceNodeId ? selected.find((n) => n.id === opts.referenceNodeId) : undefined) ??
    unlocked[0]!;
  const refBox = getBox(refNode);
  const targetW = Math.max(minWidth, snapValue(refBox.width, snapToGrid, gridSize));
  const targetH = Math.max(minHeight, snapValue(refBox.height, snapToGrid, gridSize));

  const updates = new Map<string, { width: number; height: number }>();
  const previewRects: FlowRect[] = [];
  const changedIds: string[] = [];

  for (const n of unlocked) {
    const b = getBox(n);
    const nextW = mode === 'width' || mode === 'both' ? targetW : b.width;
    const nextH = mode === 'height' || mode === 'both' ? targetH : b.height;
    updates.set(n.id, { width: nextW, height: nextH });
    previewRects.push({ x: n.x, y: n.y, width: nextW, height: nextH });
    if (nextW !== n.width || nextH !== n.height) {
      changedIds.push(n.id);
    }
  }

  const nextNodes = nodes.map((n) => {
    const up = updates.get(n.id);
    return up ? { ...n, width: up.width, height: up.height } : n;
  });

  return { nodes: nextNodes, changedIds, skippedLockedIds, previewRects };
}

/** Computes snapped resized node dimensions with safe minimum bounds. */
export function computeResizedNode(
  node: FlowNode,
  size: { width?: number; height?: number },
  opts: FlowGeometryTransformOptions = {}
): { node: FlowNode; changed: boolean } {
  if (node.locked) return { node, changed: false };
  const snapToGrid = opts.snapToGrid ?? true;
  const gridSize = Math.max(4, opts.gridSize ?? 16);
  const minWidth = opts.minWidth ?? 64;
  const minHeight = opts.minHeight ?? 40;
  const current = getBox(node);

  const nextW =
    size.width !== undefined && Number.isFinite(size.width)
      ? Math.max(minWidth, snapValue(size.width, snapToGrid, gridSize))
      : current.width;
  const nextH =
    size.height !== undefined && Number.isFinite(size.height)
      ? Math.max(minHeight, snapValue(size.height, snapToGrid, gridSize))
      : current.height;

  const changed = nextW !== node.width || nextH !== node.height;
  return {
    node: changed ? { ...node, width: nextW, height: nextH } : node,
    changed,
  };
}
