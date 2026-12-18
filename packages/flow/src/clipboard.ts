import type { FlowEdge, FlowNode } from './types.js';
import { cloneFlowSnapshot } from './ui-types.js';

export interface FlowClipboardPayload {
  nodes: FlowNode[];
  edges: FlowEdge[];
  pasteCount: number;
}

export interface InstantiateClipboardOptions {
  offset?: { x: number; y: number };
  snapToGrid?: boolean;
  gridSize?: number;
}

function allocateUniqueId(baseId: string, taken: Set<string>): string {
  const cleanBase = baseId.replace(/-copy(?:-\d+)?$/, '');
  let candidate = `${cleanBase}-copy`;
  let counter = 1;
  while (taken.has(candidate)) {
    counter += 1;
    candidate = `${cleanBase}-copy-${counter}`;
  }
  taken.add(candidate);
  return candidate;
}

function snapCoord(val: number, snapToGrid: boolean, gridSize: number): number {
  if (!snapToGrid || gridSize <= 1) return Math.round(val);
  return Math.round(val / gridSize) * gridSize;
}

/** Captures selected nodes and internal connections between them, excluding external edges. */
export function extractFlowClipboardSelection(
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[],
  selectedNodeIds: ReadonlySet<string>
): FlowClipboardPayload | null {
  if (selectedNodeIds.size === 0) return null;
  const selectedNodes = nodes.filter((n) => selectedNodeIds.has(n.id));
  if (selectedNodes.length === 0) return null;

  const internalEdges = edges.filter(
    (e) => selectedNodeIds.has(e.sourceNodeId) && selectedNodeIds.has(e.targetNodeId)
  );
  const cloned = cloneFlowSnapshot({
    nodes: selectedNodes,
    edges: internalEdges,
    groups: [],
  });

  return {
    nodes: cloned.nodes,
    edges: cloned.edges,
    pasteCount: 0,
  };
}

/** Allocates new IDs and shifted coordinates for a clipboard payload without mutating inputs. */
export function instantiateFlowClipboardPaste(
  payload: FlowClipboardPayload,
  existingNodes: readonly FlowNode[],
  existingEdges: readonly FlowEdge[],
  opts: InstantiateClipboardOptions = {}
): { nodes: FlowNode[]; edges: FlowEdge[]; nextPasteCount: number } {
  const gridSize = Math.max(4, opts.gridSize ?? 16);
  const snapToGrid = opts.snapToGrid ?? true;
  const step = Math.max(16, gridSize * 2);
  const nextPasteCount = payload.pasteCount + 1;
  const dx = opts.offset?.x ?? step * nextPasteCount;
  const dy = opts.offset?.y ?? step * nextPasteCount;

  const takenNodeIds = new Set(existingNodes.map((n) => n.id));
  const takenEdgeIds = new Set(existingEdges.map((e) => e.id));
  const idMap = new Map<string, string>();

  const cloned = cloneFlowSnapshot({
    nodes: payload.nodes,
    edges: payload.edges,
    groups: [],
  });

  const nodes: FlowNode[] = cloned.nodes.map((node) => {
    const newId = allocateUniqueId(node.id, takenNodeIds);
    idMap.set(node.id, newId);
    const next: FlowNode = {
      ...node,
      id: newId,
      x: snapCoord(node.x + dx, snapToGrid, gridSize),
      y: snapCoord(node.y + dy, snapToGrid, gridSize),
    };
    delete next.locked;
    return next;
  });

  const edges: FlowEdge[] = cloned.edges
    .filter((edge) => idMap.has(edge.sourceNodeId) && idMap.has(edge.targetNodeId))
    .map((edge) => ({
      ...edge,
      id: allocateUniqueId(edge.id, takenEdgeIds),
      sourceNodeId: idMap.get(edge.sourceNodeId)!,
      targetNodeId: idMap.get(edge.targetNodeId)!,
    }));

  return { nodes, edges, nextPasteCount };
}
