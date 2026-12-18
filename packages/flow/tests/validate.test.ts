import { describe, expect, it } from 'vitest';
import { canConnectPorts, detectFlowCycles, validateFlowGraph } from '../src/validate.js';
import type { FlowEdge, FlowNode } from '../src/types.js';

describe('flow graph validation and port compatibility', () => {
  const nodes: FlowNode[] = [
    {
      id: 'src',
      label: 'Source',
      x: 0,
      y: 0,
      ports: [
        { id: 'out-table', direction: 'out', dataType: 'table', maxConnections: 1 },
        { id: 'in-only', direction: 'in', dataType: 'table' },
      ],
    },
    {
      id: 'mid',
      label: 'Transform',
      x: 200,
      y: 0,
      ports: [
        { id: 'in-table', direction: 'in', dataType: 'table', maxConnections: 1 },
        { id: 'in-num', direction: 'in', dataType: 'number' },
        { id: 'out-num', direction: 'out', dataType: 'number' },
      ],
    },
    {
      id: 'dst',
      label: 'Sink',
      x: 400,
      y: 0,
      ports: [{ id: 'in-table', direction: 'in', dataType: 'table' }],
    },
  ];

  it('enforces port direction, dataType compatibility, self-loops, duplicates, and maxConnections', () => {
    const existing: FlowEdge[] = [
      { id: 'e1', sourceNodeId: 'src', sourcePortId: 'out-table', targetNodeId: 'mid', targetPortId: 'in-table' },
    ];

    // Compatible open connection
    expect(canConnectPorts(nodes, [], 'src', 'out-table', 'mid', 'in-table').compatible).toBe(true);
    // Max connections reached on source port
    expect(canConnectPorts(nodes, existing, 'src', 'out-table', 'dst', 'in-table').compatible).toBe(false);
    // Self-loop rejected
    expect(canConnectPorts(nodes, [], 'src', 'out-table', 'src', 'in-only').compatible).toBe(false);
    // Wrong direction
    expect(canConnectPorts(nodes, [], 'src', 'in-only', 'mid', 'in-table').compatible).toBe(false);
    expect(canConnectPorts(nodes, [], 'src', 'out-table', 'mid', 'out-num').compatible).toBe(false);
    // Data type mismatch
    expect(canConnectPorts(nodes, [], 'src', 'out-table', 'mid', 'in-num').compatible).toBe(false);
    // Duplicate edge
    expect(canConnectPorts(nodes, existing, 'src', 'out-table', 'mid', 'in-table').compatible).toBe(false);
  });

  it('validates duplicate IDs, non-finite coordinates, unknown groups, and incompatible edges', () => {
    const res = validateFlowGraph({
      groups: [{ id: 'g1', label: 'Pipeline' }, { id: 'g1', label: 'Dup' }],
      nodes: [
        {
          id: 'n1',
          label: 'One',
          x: Number.NaN,
          y: 10,
          width: -20,
          groupId: 'missing-group',
          ports: [
            { id: 'p1', direction: 'out', dataType: 'json' },
            { id: 'p1', direction: 'in', maxConnections: 0 },
          ],
        },
        { id: 'n1', label: 'Dup', x: 0, y: 0 },
      ],
      edges: [
        { id: 'e1', sourceNodeId: 'n1', sourcePortId: 'p1', targetNodeId: 'n1', targetPortId: 'p1' },
      ],
    });

    expect(res.valid).toBe(false);
    const codes = new Set(res.issues.map((i) => i.code));
    expect(codes.has('DUPLICATE_ID')).toBe(true);
    expect(codes.has('INVALID_COORDS')).toBe(true);
    expect(codes.has('INVALID_SIZE')).toBe(true);
    expect(codes.has('UNKNOWN_GROUP')).toBe(true);
    expect(codes.has('INVALID_CAPACITY')).toBe(true);
    expect(codes.has('INCOMPATIBLE_CONNECTION')).toBe(true);
  });

  it('detects dependency cycles deterministically', () => {
    const cycleNodes: FlowNode[] = [
      { id: 'a', label: 'A', x: 0, y: 0 },
      { id: 'b', label: 'B', x: 100, y: 0 },
      { id: 'c', label: 'C', x: 200, y: 0 },
    ];
    const cycleEdges: FlowEdge[] = [
      { id: 'e1', sourceNodeId: 'a', targetNodeId: 'b' },
      { id: 'e2', sourceNodeId: 'b', targetNodeId: 'c' },
      { id: 'e3', sourceNodeId: 'c', targetNodeId: 'a' },
    ];
    expect(detectFlowCycles(cycleNodes, cycleEdges)).toEqual([['a', 'b', 'c', 'a']]);
  });

  it('rejects null or primitive node, edge, group, and label entries with actionable paths (issue #16)', () => {
    const nullNodeRes = validateFlowGraph({
      nodes: [null as unknown as FlowNode],
      edges: [],
    });
    expect(nullNodeRes.valid).toBe(false);
    expect(nullNodeRes.issues[0]).toMatchObject({ path: 'nodes[0]', code: 'INVALID_NODE' });

    const numLabelRes = validateFlowGraph({
      nodes: [{ id: 'a', label: 123 as unknown as string, x: 0, y: 0 }],
      edges: [],
    });
    expect(numLabelRes.valid).toBe(false);
    expect(numLabelRes.issues.some((i) => i.path === 'nodes[0].label' && i.code === 'INVALID_LABEL')).toBe(true);

    const nullEdgeGroupRes = validateFlowGraph({
      groups: [null as unknown as { id: string; label: string }],
      nodes: [{ id: 'a', label: 'A', x: 0, y: 0 }],
      edges: [null as unknown as FlowEdge],
    });
    expect(nullEdgeGroupRes.valid).toBe(false);
    expect(nullEdgeGroupRes.issues.some((i) => i.path === 'groups[0]' && i.code === 'INVALID_GROUP')).toBe(true);
    expect(nullEdgeGroupRes.issues.some((i) => i.path === 'edges[0]' && i.code === 'INVALID_EDGE')).toBe(true);
  });

  it('rejects malformed sequence participant, message, note, and frame labels (F12)', () => {
    const missingLabel = validateFlowGraph({
      nodes: [],
      edges: [],
      sequence: {
        participants: [{ id: 'a' } as unknown as { id: string; label: string }],
        messages: [],
      },
    });
    expect(missingLabel.valid).toBe(false);
    expect(missingLabel.issues.some((i) => i.path === 'sequence.participants[0].label')).toBe(true);

    const nestedMalformed = validateFlowGraph({
      nodes: [],
      edges: [],
      sequence: {
        participants: [
          { id: 'a', label: 'Client' },
          { id: 'b', label: 42 as unknown as string },
        ],
        messages: [
          { id: 'm1', from: 'a', to: 'b', label: 99 as unknown as string },
        ],
        frames: [
          {
            id: 'f1',
            kind: 'alt',
            label: 123 as unknown as string,
            startMessageIndex: 0,
            endMessageIndex: 0,
            dividers: [{ beforeMessageIndex: 0, label: false as unknown as string }],
          },
        ],
        notes: [
          {
            id: 'n1',
            placement: 'over',
            participants: ['a'],
            text: null as unknown as string,
            afterMessageIndex: 0,
          },
        ],
      },
    });
    expect(nestedMalformed.valid).toBe(false);
    const paths = new Set(nestedMalformed.issues.map((i) => i.path));
    expect(paths.has('sequence.participants[1].label')).toBe(true);
    expect(paths.has('sequence.messages[0].label')).toBe(true);
    expect(paths.has('sequence.frames[0].label')).toBe(true);
    expect(paths.has('sequence.frames[0].dividers[0].label')).toBe(true);
    expect(paths.has('sequence.notes[0].text')).toBe(true);
  });

  it('validates direction, edge routing, port side, and group geometry consistently (F23)', () => {
    const res = validateFlowGraph({
      direction: 'DIAGONAL' as unknown as 'LR',
      groups: [{ id: 'g1', label: 'G1', x: Number.NaN, y: 0, width: -10, height: 0, padding: -4 }],
      nodes: [
        {
          id: 'n1',
          label: 'One',
          x: 0,
          y: 0,
          ports: [{ id: 'p1', direction: 'out', side: 'center' as unknown as 'right' }],
        },
        { id: 'n2', label: 'Two', x: 200, y: 0 },
      ],
      edges: [
        { id: 'e1', sourceNodeId: 'n1', targetNodeId: 'n2', routing: 'curved' as unknown as 'bezier' },
      ],
    });
    expect(res.valid).toBe(false);
    const paths = new Set(res.issues.map((i) => i.path));
    expect(paths.has('direction')).toBe(true);
    expect(paths.has('groups[0].x')).toBe(true);
    expect(paths.has('groups[0].width')).toBe(true);
    expect(paths.has('groups[0].height')).toBe(true);
    expect(paths.has('groups[0].padding')).toBe(true);
    expect(paths.has('nodes[0].ports[0].side')).toBe(true);
    expect(paths.has('edges[0].routing')).toBe(true);

    // Omitted defaults remain valid
    expect(
      validateFlowGraph({
        groups: [{ id: 'g1', label: 'G1' }],
        nodes: [
          { id: 'n1', label: 'One', x: 0, y: 0, ports: [{ id: 'p1', direction: 'out' }] },
          { id: 'n2', label: 'Two', x: 200, y: 0 },
        ],
        edges: [{ id: 'e1', sourceNodeId: 'n1', targetNodeId: 'n2' }],
      }).valid
    ).toBe(true);
  });

  it('handles 10,000-node acyclic and cyclic chains in detectFlowCycles without stack overflow (F24)', () => {
    const count = 10_000;
    const deepNodes: FlowNode[] = [];
    const deepEdges: FlowEdge[] = [];
    for (let i = 0; i < count; i++) {
      deepNodes.push({ id: `n${i}`, label: `N${i}`, x: i * 10, y: 0 });
      if (i > 0) {
        deepEdges.push({ id: `e${i}`, sourceNodeId: `n${i - 1}`, targetNodeId: `n${i}` });
      }
    }
    expect(detectFlowCycles(deepNodes, deepEdges)).toEqual([]);

    const cyclicEdges = [
      ...deepEdges,
      { id: 'back', sourceNodeId: `n${count - 1}`, targetNodeId: 'n0' },
    ];
    const cycles = detectFlowCycles(deepNodes, cyclicEdges);
    expect(cycles).toHaveLength(1);
    expect(cycles[0]![0]).toBe('n0');
    expect(cycles[0]![cycles[0]!.length - 1]).toBe('n0');
    expect(cycles[0]!.length).toBe(count + 1);
  });

  it('rejects conflicting diagram payloads cleanly (FL14.5)', () => {
    const twoSpecial = validateFlowGraph({
      nodes: [],
      edges: [],
      sequence: { participants: [{ id: 'a', label: 'A' }], messages: [] },
      timeline: { sections: [{ id: 's1', title: 'S1', periods: [] }] },
    });
    expect(twoSpecial.valid).toBe(false);
    expect(twoSpecial.issues.some((i) => i.code === 'CONFLICTING_DIAGRAM_PAYLOAD' && i.path === 'timeline')).toBe(true);

    const mixedNodesAndSpecial = validateFlowGraph({
      nodes: [{ id: 'n1', label: 'N1', x: 0, y: 0 }],
      edges: [],
      sequence: { participants: [{ id: 'a', label: 'A' }], messages: [] },
    });
    expect(mixedNodesAndSpecial.valid).toBe(false);
    expect(mixedNodesAndSpecial.issues.some((i) => i.code === 'CONFLICTING_DIAGRAM_PAYLOAD' && i.path === 'sequence')).toBe(true);
  });

  it('validates metadata, viewport, and ignoreEdgeId port capacity reconnection checks (FL15.1, FL15.2)', () => {
    const badMetaVp = validateFlowGraph({
      metadata: 'invalid' as unknown as Record<string, unknown>,
      viewport: { x: 0, y: 0, zoom: 0 },
      nodes: [],
      edges: [],
    });
    expect(badMetaVp.valid).toBe(false);
    expect(badMetaVp.issues.some((i) => i.path === 'metadata')).toBe(true);
    expect(badMetaVp.issues.some((i) => i.path === 'viewport' && i.code === 'INVALID_VIEWPORT')).toBe(true);

    const nodes: FlowNode[] = [
      { id: 'n1', label: 'Src', x: 0, y: 0, ports: [{ id: 'out1', direction: 'out', dataType: 'rows', maxConnections: 1 }] },
      { id: 'n2', label: 'Dst A', x: 200, y: 0, ports: [{ id: 'inA', direction: 'in', dataType: 'rows', maxConnections: 1 }] },
      { id: 'n3', label: 'Dst B', x: 200, y: 120, ports: [{ id: 'inB', direction: 'in', dataType: 'rows', maxConnections: 1 }] },
    ];
    const edges: FlowEdge[] = [
      { id: 'e1', sourceNodeId: 'n1', sourcePortId: 'out1', targetNodeId: 'n2', targetPortId: 'inA' },
    ];
    // Reconnecting e1 from n1:out1 -> n3:inB should pass when ignoring e1, even though out1 maxConnections is 1
    expect(canConnectPorts(nodes, edges, 'n1', 'out1', 'n3', 'inB', 'e1').compatible).toBe(true);
    // Without ignoring e1, a new edge from out1 is blocked by maxConnections=1
    expect(canConnectPorts(nodes, edges, 'n1', 'out1', 'n3', 'inB').compatible).toBe(false);
  });

  it('validates finite manual edge waypoints cleanly (FL15.6)', () => {
    const validGraph = validateFlowGraph({
      nodes: [
        { id: 'n1', label: 'Src', x: 0, y: 0 },
        { id: 'n2', label: 'Dst', x: 200, y: 0 },
      ],
      edges: [
        {
          id: 'e1',
          sourceNodeId: 'n1',
          targetNodeId: 'n2',
          routing: 'orthogonal',
          waypoints: [{ x: 100, y: 80 }],
        },
      ],
    });
    expect(validGraph.valid).toBe(true);

    const invalidGraph = validateFlowGraph({
      nodes: [
        { id: 'n1', label: 'Src', x: 0, y: 0 },
        { id: 'n2', label: 'Dst', x: 200, y: 0 },
      ],
      edges: [
        {
          id: 'e1',
          sourceNodeId: 'n1',
          targetNodeId: 'n2',
          waypoints: [{ x: Number.NaN, y: 40 }],
        },
      ],
    });
    expect(invalidGraph.valid).toBe(false);
    expect(invalidGraph.issues.some((i) => i.code === 'INVALID_WAYPOINT')).toBe(true);
  });
});
