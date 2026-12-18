import type { FlowEdge, FlowNode } from './types.js';

export type FlowTraceDirection = 'incoming' | 'outgoing' | 'both';

export interface FlowNodeSearchMatch {
  nodeId: string;
  label: string;
  type?: string;
  matchedIn: string[];
}

export interface FlowTracedEdgeSummary {
  edgeId: string;
  sourceNodeId: string;
  targetNodeId: string;
  label?: string;
}

export interface FlowDependencyTrace {
  originNodeId: string;
  direction: FlowTraceDirection;
  nodeIds: string[];
  edgeIds: string[];
  edges: FlowTracedEdgeSummary[];
  summaryText: string;
}

function includesNormalized(value: string | undefined, q: string): boolean {
  return typeof value === 'string' && value.toLowerCase().includes(q);
}

/** Searches flow nodes case-insensitively across ID, label, subtitle, type, stereotype, ER fields, UML members, object slots, and ports. */
export function searchFlowNodes(
  nodes: readonly FlowNode[],
  query: string
): FlowNodeSearchMatch[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const matches: FlowNodeSearchMatch[] = [];
  for (const node of nodes) {
    const matchedIn: string[] = [];
    if (includesNormalized(node.id, q)) matchedIn.push('id');
    if (includesNormalized(node.label, q)) matchedIn.push('label');
    if (includesNormalized(node.subtitle, q)) matchedIn.push('subtitle');
    if (includesNormalized(node.type, q)) matchedIn.push('type');
    if (includesNormalized(node.stereotype, q)) matchedIn.push('stereotype');

    if (
      node.fields?.some(
        (f) =>
          includesNormalized(f.name, q) ||
          includesNormalized(f.type, q) ||
          includesNormalized(f.key, q)
      )
    ) {
      matchedIn.push('fields');
    }
    if (
      node.attributes?.some(
        (m) => includesNormalized(m.name, q) || includesNormalized(m.type, q)
      )
    ) {
      matchedIn.push('attributes');
    }
    if (
      node.methods?.some(
        (m) =>
          includesNormalized(m.name, q) ||
          includesNormalized(m.type, q) ||
          includesNormalized(m.params, q)
      )
    ) {
      matchedIn.push('methods');
    }
    if (
      node.slots?.some(
        (s) => includesNormalized(s.name, q) || includesNormalized(s.value, q)
      )
    ) {
      matchedIn.push('slots');
    }
    if (
      node.ports?.some(
        (p) =>
          includesNormalized(p.id, q) ||
          includesNormalized(p.label, q) ||
          includesNormalized(p.dataType, q)
      )
    ) {
      matchedIn.push('ports');
    }

    if (matchedIn.length > 0) {
      matches.push({
        nodeId: node.id,
        label: node.label,
        ...(node.type ? { type: node.type } : {}),
        matchedIn,
      });
    }
  }
  return matches;
}

/** Traverses incoming, outgoing, or bidirectional dependencies from an origin node with cycle protection. */
export function traceFlowDependencies(
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[],
  originNodeId: string,
  direction: FlowTraceDirection = 'both'
): FlowDependencyTrace {
  const nodeById = new Map<string, FlowNode>();
  const outByNode = new Map<string, FlowEdge[]>();
  const inByNode = new Map<string, FlowEdge[]>();

  for (const n of nodes) {
    nodeById.set(n.id, n);
  }
  for (const e of edges) {
    const outList = outByNode.get(e.sourceNodeId);
    if (outList) outList.push(e);
    else outByNode.set(e.sourceNodeId, [e]);

    const inList = inByNode.get(e.targetNodeId);
    if (inList) inList.push(e);
    else inByNode.set(e.targetNodeId, [e]);
  }

  const origin = nodeById.get(originNodeId);
  if (!origin) {
    return {
      originNodeId,
      direction,
      nodeIds: [],
      edgeIds: [],
      edges: [],
      summaryText: `Node "${originNodeId}" not found.`,
    };
  }

  const visitedNodes = new Set<string>([originNodeId]);
  const visitedEdgeIds = new Set<string>();
  const orderedEdges: FlowEdge[] = [];

  const traverse = (mode: 'incoming' | 'outgoing'): void => {
    const walkVisited = new Set<string>([originNodeId]);
    const queue: string[] = [originNodeId];
    while (queue.length > 0) {
      const current = queue.shift()!;
      const adjacent = mode === 'outgoing' ? outByNode.get(current) : inByNode.get(current);
      if (!adjacent) continue;
      for (const edge of adjacent) {
        if (!visitedEdgeIds.has(edge.id)) {
          visitedEdgeIds.add(edge.id);
          orderedEdges.push(edge);
        }
        const nextId = mode === 'outgoing' ? edge.targetNodeId : edge.sourceNodeId;
        if (!walkVisited.has(nextId)) {
          walkVisited.add(nextId);
          visitedNodes.add(nextId);
          queue.push(nextId);
        }
      }
    }
  };

  if (direction === 'incoming' || direction === 'both') {
    traverse('incoming');
  }
  if (direction === 'outgoing' || direction === 'both') {
    traverse('outgoing');
  }

  const edgeSummaries: FlowTracedEdgeSummary[] = orderedEdges.map((e) => ({
    edgeId: e.id,
    sourceNodeId: e.sourceNodeId,
    targetNodeId: e.targetNodeId,
    ...(e.label ? { label: e.label } : {}),
  }));

  const labelFor = (id: string): string => nodeById.get(id)?.label ?? id;
  const summaryText =
    edgeSummaries.length === 0
      ? `No ${direction === 'both' ? '' : `${direction} `}connections for ${origin.label}.`
      : edgeSummaries
          .map(
            (e) =>
              `${labelFor(e.sourceNodeId)} -> ${labelFor(e.targetNodeId)}${e.label ? ` (${e.label})` : ''}`
          )
          .join('; ');

  return {
    originNodeId,
    direction,
    nodeIds: [...visitedNodes],
    edgeIds: orderedEdges.map((e) => e.id),
    edges: edgeSummaries,
    summaryText,
  };
}
