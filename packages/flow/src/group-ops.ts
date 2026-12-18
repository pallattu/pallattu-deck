import type { FlowEdge, FlowGroup, FlowGroupBounds, FlowNode } from './types.js';

export interface CollapsedGroupState {
  hiddenNodeIds: Set<string>;
  collapsedGroupByNodeId: Map<string, string>;
  hiddenGroupIds: Set<string>;
}

/** Checks whether setting `groupId.parentGroupId = nextParentGroupId` would introduce a cycle. */
export function wouldCreateGroupCycle(
  groups: readonly FlowGroup[],
  groupId: string,
  nextParentGroupId: string | undefined
): boolean {
  if (!nextParentGroupId) return false;
  if (nextParentGroupId === groupId) return true;
  const parentById = new Map<string, string>();
  for (const g of groups) {
    if (g.parentGroupId && g.id !== groupId) {
      parentById.set(g.id, g.parentGroupId);
    }
  }
  parentById.set(groupId, nextParentGroupId);

  const seen = new Set<string>([groupId]);
  let cur: string | undefined = nextParentGroupId;
  while (cur) {
    if (seen.has(cur)) return true;
    seen.add(cur);
    cur = parentById.get(cur);
  }
  return false;
}

/** Collects nodes and nested groups hidden under collapsed ancestors. */
export function collectCollapsedGroupState(
  nodes: readonly FlowNode[],
  groups: readonly FlowGroup[]
): CollapsedGroupState {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const topCollapsedGroup = (startGroupId: string | undefined): string | undefined => {
    let cur = startGroupId;
    const seen = new Set<string>();
    let highestCollapsed: string | undefined;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const grp = byId.get(cur);
      if (!grp) break;
      if (grp.collapsed) {
        highestCollapsed = grp.id;
      }
      cur = grp.parentGroupId;
    }
    return highestCollapsed;
  };

  const hiddenGroupIds = new Set<string>();
  for (const g of groups) {
    let cur = g.parentGroupId;
    const seen = new Set<string>([g.id]);
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const anc = byId.get(cur);
      if (!anc) break;
      if (anc.collapsed) {
        hiddenGroupIds.add(g.id);
        break;
      }
      cur = anc.parentGroupId;
    }
  }

  const hiddenNodeIds = new Set<string>();
  const collapsedGroupByNodeId = new Map<string, string>();
  for (const node of nodes) {
    if (!node.groupId) continue;
    const collapsedId = topCollapsedGroup(node.groupId);
    if (collapsedId) {
      hiddenNodeIds.add(node.id);
      collapsedGroupByNodeId.set(node.id, collapsedId);
    }
  }

  return { hiddenNodeIds, collapsedGroupByNodeId, hiddenGroupIds };
}

/** Resolves effective nodes/edges for visual routing when collapsed groups proxy cross-group connections. */
export function resolveCollapsedRoutingGraph(
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[],
  groups: readonly FlowGroup[],
  groupBounds: readonly FlowGroupBounds[]
): {
  visibleNodes: FlowNode[];
  visibleEdges: FlowEdge[];
  routingNodes: FlowNode[];
  hiddenNodeIds: Set<string>;
} {
  const { hiddenNodeIds, collapsedGroupByNodeId } = collectCollapsedGroupState(nodes, groups);
  if (hiddenNodeIds.size === 0) {
    return {
      visibleNodes: [...nodes],
      visibleEdges: [...edges],
      routingNodes: [...nodes],
      hiddenNodeIds,
    };
  }

  const boundsByGroup = new Map(groupBounds.map((gb) => [gb.groupId, gb]));
  const visibleNodes = nodes.filter((n) => !hiddenNodeIds.has(n.id));
  const routingNodes: FlowNode[] = visibleNodes.slice();

  for (const node of nodes) {
    if (!hiddenNodeIds.has(node.id)) continue;
    const cgId = collapsedGroupByNodeId.get(node.id);
    const gb = cgId ? boundsByGroup.get(cgId) : undefined;
    if (gb) {
      routingNodes.push({
        id: node.id,
        label: gb.label,
        shape: 'rect',
        x: gb.x,
        y: gb.y,
        width: gb.width,
        height: gb.height,
        ports: node.ports,
      });
    } else {
      routingNodes.push(node);
    }
  }

  const visibleEdges = edges.filter((edge) => {
    const srcGroup = collapsedGroupByNodeId.get(edge.sourceNodeId);
    const tgtGroup = collapsedGroupByNodeId.get(edge.targetNodeId);
    if (srcGroup && srcGroup === tgtGroup) {
      return false;
    }
    return true;
  });

  return { visibleNodes, visibleEdges, routingNodes, hiddenNodeIds };
}

/** Creates a new group around the selected unlocked/valid nodes and assigns their groupId. */
export function createGroupFromSelection(
  nodes: readonly FlowNode[],
  groups: readonly FlowGroup[],
  selectedNodeIds: ReadonlySet<string>,
  opts: { id?: string; label?: string; variant?: FlowGroup['variant']; parentGroupId?: string } = {}
): { nodes: FlowNode[]; groups: FlowGroup[]; group: FlowGroup } | null {
  if (selectedNodeIds.size === 0) return null;
  const members = nodes.filter((n) => selectedNodeIds.has(n.id));
  if (members.length === 0) return null;

  const existingIds = new Set(groups.map((g) => g.id));
  let id = opts.id?.trim() || `group-${groups.length + 1}`;
  let idx = groups.length + 1;
  while (existingIds.has(id)) {
    idx += 1;
    id = `group-${idx}`;
  }

  const group: FlowGroup = {
    id,
    label: opts.label?.trim() || `Group ${idx}`,
    ...(opts.variant ? { variant: opts.variant } : {}),
    ...(opts.parentGroupId && existingIds.has(opts.parentGroupId)
      ? { parentGroupId: opts.parentGroupId }
      : {}),
  };

  const nextNodes = nodes.map((n) =>
    selectedNodeIds.has(n.id) ? { ...n, groupId: id } : n
  );
  return {
    nodes: nextNodes,
    groups: [...groups, group],
    group,
  };
}

/** Renames an existing group cleanly. */
export function renameGroup(
  groups: readonly FlowGroup[],
  groupId: string,
  label: string
): FlowGroup[] | null {
  const target = groups.find((g) => g.id === groupId);
  if (!target) return null;
  const trimmed = label.trim() || target.label;
  return groups.map((g) => (g.id === groupId ? { ...g, label: trimmed } : g));
}

/** Nests or unnests a group while preventing self-parenting or cycles. */
export function nestGroup(
  groups: readonly FlowGroup[],
  groupId: string,
  parentGroupId: string | undefined
): { ok: true; groups: FlowGroup[] } | { ok: false; reason: string } {
  const target = groups.find((g) => g.id === groupId);
  if (!target) {
    return { ok: false, reason: `Unknown group "${groupId}".` };
  }
  const normalizedParent = parentGroupId || undefined;
  if (normalizedParent && !groups.some((g) => g.id === normalizedParent)) {
    return { ok: false, reason: `Unknown parent group "${normalizedParent}".` };
  }
  if (wouldCreateGroupCycle(groups, groupId, normalizedParent)) {
    return { ok: false, reason: `Cannot nest "${groupId}" under "${normalizedParent}" (cycle detected).` };
  }
  const next = groups.map((g) => {
    if (g.id !== groupId) return g;
    const copy = { ...g };
    if (normalizedParent) copy.parentGroupId = normalizedParent;
    else delete copy.parentGroupId;
    return copy;
  });
  return { ok: true, groups: next };
}

/** Sets a group's collapsed state. */
export function setGroupCollapsed(
  groups: readonly FlowGroup[],
  groupId: string,
  collapsed: boolean
): FlowGroup[] | null {
  if (!groups.some((g) => g.id === groupId)) return null;
  return groups.map((g) => (g.id === groupId ? { ...g, collapsed } : g));
}

/** Dissolves a group while promoting direct members and child groups to its parentGroupId and keeping edges intact. */
export function ungroupNodes(
  nodes: readonly FlowNode[],
  groups: readonly FlowGroup[],
  groupId: string
): { nodes: FlowNode[]; groups: FlowGroup[] } | null {
  const target = groups.find((g) => g.id === groupId);
  if (!target) return null;
  const inheritedParent = target.parentGroupId;

  const nextGroups = groups
    .filter((g) => g.id !== groupId)
    .map((g) => {
      if (g.parentGroupId !== groupId) return g;
      const copy = { ...g };
      if (inheritedParent) copy.parentGroupId = inheritedParent;
      else delete copy.parentGroupId;
      return copy;
    });

  const nextNodes = nodes.map((n) => {
    if (n.groupId !== groupId) return n;
    const copy = { ...n };
    if (inheritedParent) copy.groupId = inheritedParent;
    else delete copy.groupId;
    return copy;
  });

  return { nodes: nextNodes, groups: nextGroups };
}

/** Moves unlocked selected nodes across ordered groups/lanes by step delta (-1 previous, +1 next). */
export function moveNodesBetweenGroups(
  nodes: readonly FlowNode[],
  groups: readonly FlowGroup[],
  nodeIds: ReadonlySet<string>,
  delta: -1 | 1
): { nodes: FlowNode[]; movedNodeIds: string[]; skippedLockedIds: string[] } | null {
  if (groups.length === 0 || nodeIds.size === 0) return null;
  const groupIds = groups.map((g) => g.id);
  const movedNodeIds: string[] = [];
  const skippedLockedIds: string[] = [];

  const nextNodes = nodes.map((node) => {
    if (!nodeIds.has(node.id)) return node;
    if (node.locked) {
      skippedLockedIds.push(node.id);
      return node;
    }
    const curIdx = node.groupId ? groupIds.indexOf(node.groupId) : -1;
    let nextIdx: number;
    if (curIdx < 0) {
      nextIdx = delta > 0 ? 0 : groupIds.length - 1;
    } else {
      nextIdx = (curIdx + delta + groupIds.length) % groupIds.length;
    }
    const nextGroupId = groupIds[nextIdx]!;
    if (nextGroupId === node.groupId) return node;
    movedNodeIds.push(node.id);
    return { ...node, groupId: nextGroupId };
  });

  return { nodes: nextNodes, movedNodeIds, skippedLockedIds };
}
