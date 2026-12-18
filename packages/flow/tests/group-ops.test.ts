import { describe, expect, it } from 'vitest';
import {
  collectCollapsedGroupState,
  createGroupFromSelection,
  moveNodesBetweenGroups,
  nestGroup,
  renameGroup,
  resolveCollapsedRoutingGraph,
  setGroupCollapsed,
  ungroupNodes,
  wouldCreateGroupCycle,
} from '../src/group-ops.js';
import { computeGroupBounds } from '../src/layout.js';
import type { FlowEdge, FlowGroup, FlowNode } from '../src/types.js';
import { validateFlowGraph } from '../src/validate.js';

describe('flow group and swimlane authoring (FL15.5)', () => {
  const baseNodes: FlowNode[] = [
    { id: 'a', label: 'A', x: 64, y: 64, groupId: 'g1' },
    { id: 'b', label: 'B', x: 240, y: 64, groupId: 'g1' },
    { id: 'c', label: 'C', x: 480, y: 64, groupId: 'g2' },
    { id: 'd', label: 'Locked', x: 64, y: 200, groupId: 'g1', locked: true },
  ];
  const baseEdges: FlowEdge[] = [
    { id: 'e_intra', sourceNodeId: 'a', targetNodeId: 'b', label: 'inside' },
    { id: 'e_cross', sourceNodeId: 'b', targetNodeId: 'c', label: 'cross' },
  ];
  const baseGroups: FlowGroup[] = [
    { id: 'g1', label: 'Lane 1' },
    { id: 'g2', label: 'Lane 2' },
  ];

  it('creates groups, renames, nests while preventing cycles, and validates cyclic graphs', () => {
    const created = createGroupFromSelection(
      [{ id: 'x1', label: 'X1', x: 0, y: 0 }, { id: 'x2', label: 'X2', x: 200, y: 0 }],
      [],
      new Set(['x1', 'x2']),
      { label: 'Backend' }
    );
    expect(created?.group.label).toBe('Backend');
    expect(created?.nodes.every((n) => n.groupId === created.group.id)).toBe(true);

    const renamed = renameGroup(baseGroups, 'g1', 'Renamed Lane');
    expect(renamed?.[0]?.label).toBe('Renamed Lane');

    const nestedOk = nestGroup(baseGroups, 'g2', 'g1');
    expect(nestedOk.ok).toBe(true);
    if (nestedOk.ok) {
      expect(wouldCreateGroupCycle(nestedOk.groups, 'g1', 'g2')).toBe(true);
      const cycleBlocked = nestGroup(nestedOk.groups, 'g1', 'g2');
      expect(cycleBlocked.ok).toBe(false);
    }

    const cycleValidation = validateFlowGraph({
      nodes: baseNodes,
      edges: baseEdges,
      groups: [
        { id: 'g1', label: 'One', parentGroupId: 'g2' },
        { id: 'g2', label: 'Two', parentGroupId: 'g1' },
      ],
    });
    expect(cycleValidation.valid).toBe(false);
    expect(cycleValidation.issues.some((i) => i.code === 'GROUP_CYCLE')).toBe(true);
  });

  it('collapses groups to hide internal nodes/edges while proxying cross-group edges and supports ungroup & lane move', () => {
    const collapsed = setGroupCollapsed(baseGroups, 'g1', true)!;
    const state = collectCollapsedGroupState(baseNodes, collapsed);
    expect([...state.hiddenNodeIds].sort()).toEqual(['a', 'b', 'd']);

    const bounds = computeGroupBounds(baseNodes, collapsed);
    expect(bounds.find((gb) => gb.groupId === 'g1')?.collapsed).toBe(true);

    const routed = resolveCollapsedRoutingGraph(baseNodes, baseEdges, collapsed, bounds);
    expect(routed.visibleNodes.map((n) => n.id)).toEqual(['c']);
    expect(routed.visibleEdges.map((e) => e.id)).toEqual(['e_cross']);

    const moved = moveNodesBetweenGroups(baseNodes, baseGroups, new Set(['a', 'd']), 1)!;
    expect(moved.movedNodeIds).toEqual(['a']);
    expect(moved.skippedLockedIds).toEqual(['d']);
    expect(moved.nodes.find((n) => n.id === 'a')?.groupId).toBe('g2');
    expect(moved.nodes.find((n) => n.id === 'd')?.groupId).toBe('g1');

    const ungrouped = ungroupNodes(baseNodes, baseGroups, 'g1')!;
    expect(ungrouped.groups.map((g) => g.id)).toEqual(['g2']);
    expect(ungrouped.nodes.find((n) => n.id === 'a')?.groupId).toBeUndefined();
  });
});
