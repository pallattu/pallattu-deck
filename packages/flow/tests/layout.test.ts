import { describe, expect, it } from 'vitest';
import {
  DEFAULT_NODE_HEIGHT,
  DEFAULT_NODE_WIDTH,
  autoLayoutFlowGraph,
  computeGraphBounds,
  computeGroupBounds,
} from '../src/layout.js';
import type { FlowEdge, FlowGroup, FlowNode } from '../src/types.js';

describe('flow hierarchical layout and bounds', () => {
  const sampleNodes: FlowNode[] = [
    { id: 'n1', label: 'Ingest', x: 0, y: 0, groupId: 'g1' },
    { id: 'n2', label: 'Clean', x: 0, y: 0, groupId: 'g1' },
    { id: 'n3', label: 'Enrich', x: 0, y: 0 },
    { id: 'n4', label: 'Export', x: 0, y: 0 },
  ];
  const sampleEdges: FlowEdge[] = [
    { id: 'e1', sourceNodeId: 'n1', targetNodeId: 'n2' },
    { id: 'e2', sourceNodeId: 'n1', targetNodeId: 'n3' },
    { id: 'e3', sourceNodeId: 'n2', targetNodeId: 'n4' },
    { id: 'e4', sourceNodeId: 'n3', targetNodeId: 'n4' },
  ];
  const sampleGroups: FlowGroup[] = [{ id: 'g1', label: 'Prep', padding: 20 }];

  it('lays out DAGs cleanly across LR, RL, TB, and BT directions', () => {
    const lr = autoLayoutFlowGraph(sampleNodes, sampleEdges, { direction: 'LR' }, sampleGroups);
    const lrMap = new Map(lr.nodes.map((n) => [n.id, n]));
    expect(lr.layers).toEqual([['n1'], ['n2', 'n3'], ['n4']]);
    expect(lrMap.get('n1')!.x).toBeLessThan(lrMap.get('n2')!.x);
    expect(lrMap.get('n2')!.x).toBeLessThan(lrMap.get('n4')!.x);
    expect(lr.groupBounds).toHaveLength(1);
    expect(lr.groupBounds[0]!.nodeIds).toEqual(['n1', 'n2']);

    const rl = autoLayoutFlowGraph(sampleNodes, sampleEdges, { direction: 'RL' });
    const rlMap = new Map(rl.nodes.map((n) => [n.id, n]));
    expect(rlMap.get('n1')!.x).toBeGreaterThan(rlMap.get('n2')!.x);
    expect(rlMap.get('n2')!.x).toBeGreaterThan(rlMap.get('n4')!.x);

    const tb = autoLayoutFlowGraph(sampleNodes, sampleEdges, { direction: 'TB' });
    const tbMap = new Map(tb.nodes.map((n) => [n.id, n]));
    expect(tbMap.get('n1')!.y).toBeLessThan(tbMap.get('n2')!.y);
    expect(tbMap.get('n2')!.y).toBeLessThan(tbMap.get('n4')!.y);

    const bt = autoLayoutFlowGraph(sampleNodes, sampleEdges, { direction: 'BT' });
    const btMap = new Map(bt.nodes.map((n) => [n.id, n]));
    expect(btMap.get('n1')!.y).toBeGreaterThan(btMap.get('n2')!.y);
    expect(btMap.get('n2')!.y).toBeGreaterThan(btMap.get('n4')!.y);
  });

  it('handles cyclic graphs deterministically without hanging and reports reversed back-edges', () => {
    const cyclicEdges: FlowEdge[] = [
      ...sampleEdges,
      { id: 'back', sourceNodeId: 'n4', targetNodeId: 'n1' },
    ];
    const res = autoLayoutFlowGraph(sampleNodes, cyclicEdges, { direction: 'LR' });
    expect(res.reversedEdgeIds).toEqual(['back']);
    expect(res.nodes).toHaveLength(4);
    expect(res.bounds.width).toBeGreaterThan(DEFAULT_NODE_WIDTH);
    expect(res.bounds.height).toBeGreaterThan(DEFAULT_NODE_HEIGHT);
  });

  it('computes accurate group bounds and overall graph bounds', () => {
    const positioned: FlowNode[] = [
      { id: 'a', label: 'A', x: 100, y: 100, width: 160, height: 60, groupId: 'g1' },
      { id: 'b', label: 'B', x: 320, y: 180, width: 180, height: 80, groupId: 'g1' },
    ];
    const groups: FlowGroup[] = [{ id: 'g1', label: 'Group', padding: 15 }];
    const gb = computeGroupBounds(positioned, groups);
    expect(gb[0]).toEqual({
      groupId: 'g1',
      label: 'Group',
      x: 85,
      y: 85,
      width: 430,
      height: 190,
      nodeIds: ['a', 'b'],
    });

    expect(computeGraphBounds(positioned, groups)).toEqual({
      x: 85,
      y: 85,
      width: 430,
      height: 190,
    });
    expect(computeGraphBounds([], groups)).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });

  it('auto-layouts 10,000-node acyclic and cyclic chains without stack overflow (F24)', () => {
    const count = 10_000;
    const deepNodes: FlowNode[] = [];
    const deepEdges: FlowEdge[] = [];
    for (let i = 0; i < count; i++) {
      deepNodes.push({ id: `n${i}`, label: `Node ${i}`, x: 0, y: 0 });
      if (i > 0) {
        deepEdges.push({ id: `e${i}`, sourceNodeId: `n${i - 1}`, targetNodeId: `n${i}` });
      }
    }

    const acyclic = autoLayoutFlowGraph(deepNodes, deepEdges, { direction: 'LR' });
    expect(acyclic.nodes).toHaveLength(count);
    expect(acyclic.layers).toHaveLength(count);
    expect(acyclic.reversedEdgeIds).toEqual([]);

    const cyclic = autoLayoutFlowGraph(
      deepNodes,
      [...deepEdges, { id: 'back', sourceNodeId: `n${count - 1}`, targetNodeId: 'n0' }],
      { direction: 'LR' }
    );
    expect(cyclic.nodes).toHaveLength(count);
    expect(cyclic.reversedEdgeIds).toEqual(['back']);
  });

  it('expands graph bounds to contain long edge labels and endpoint labels (F25)', () => {
    const nodes: FlowNode[] = [
      { id: 'a', label: 'A', x: 100, y: 100, width: 120, height: 60 },
      { id: 'b', label: 'B', x: 320, y: 100, width: 120, height: 60 },
    ];
    const edges: FlowEdge[] = [
      {
        id: 'e1',
        sourceNodeId: 'a',
        targetNodeId: 'b',
        label: 'W'.repeat(80),
        sourceLabel: '0..*',
        targetLabel: '1..*',
      },
    ];
    const nodeOnly = computeGraphBounds(nodes, []);
    const withEdges = computeGraphBounds(nodes, [], DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT, {
      direction: 'LR',
      edges,
    });
    expect(withEdges.x).toBeLessThan(nodeOnly.x);
    expect(withEdges.x + withEdges.width).toBeGreaterThan(nodeOnly.x + nodeOnly.width);
    expect(withEdges.width).toBeGreaterThan(800);
  });

  it('keeps locked node positions fixed by default during auto layout and avoids overlap (FL14.3)', () => {
    const nodes: FlowNode[] = [
      { id: 'pin', label: 'Pinned', x: 128, y: 64, width: 140, height: 64, locked: true },
      { id: 'a', label: 'Source', x: 400, y: 300, width: 140, height: 64 },
      { id: 'b', label: 'Next', x: 500, y: 300, width: 140, height: 64 },
    ];
    const edges: FlowEdge[] = [
      { id: 'e1', sourceNodeId: 'pin', targetNodeId: 'a' },
      { id: 'e2', sourceNodeId: 'a', targetNodeId: 'b' },
    ];

    const respected = autoLayoutFlowGraph(nodes, edges, { direction: 'LR' });
    const pinAfter = respected.nodes.find((n) => n.id === 'pin')!;
    expect(pinAfter.x).toBe(128);
    expect(pinAfter.y).toBe(64);

    // Every unlocked node should not overlap the pinned node
    for (const u of respected.nodes) {
      if (u.id === 'pin') continue;
      const uw = u.width ?? DEFAULT_NODE_WIDTH;
      const uh = u.height ?? DEFAULT_NODE_HEIGHT;
      const pw = pinAfter.width ?? DEFAULT_NODE_WIDTH;
      const ph = pinAfter.height ?? DEFAULT_NODE_HEIGHT;
      const overlaps =
        u.x < pinAfter.x + pw &&
        u.x + uw > pinAfter.x &&
        u.y < pinAfter.y + ph &&
        u.y + uh > pinAfter.y;
      expect(overlaps).toBe(false);
    }

    // Opt-out via respectLocks: false moves the node
    const overridden = autoLayoutFlowGraph(nodes, edges, { direction: 'LR', respectLocks: false });
    const pinMoved = overridden.nodes.find((n) => n.id === 'pin')!;
    expect({ x: pinMoved.x, y: pinMoved.y }).toEqual({ x: 40, y: 40 });
  });
});
