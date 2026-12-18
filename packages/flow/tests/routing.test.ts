import { describe, expect, it } from 'vitest';
import { buildFlowSvgMarkup } from '../src/export-svg.js';
import { resolvePortAnchor, routeAllFlowEdges, routeFlowEdge } from '../src/routing.js';
import type { FlowEdge, FlowNode } from '../src/types.js';

describe('flow port anchors and edge routing', () => {
  const nodes: FlowNode[] = [
    {
      id: 'a',
      label: 'Source',
      x: 0,
      y: 0,
      width: 160,
      height: 90,
      ports: [
        { id: 'o1', direction: 'out', side: 'right' },
        { id: 'o2', direction: 'out', side: 'right' },
      ],
    },
    {
      id: 'b',
      label: 'Forward Target',
      x: 300,
      y: 60,
      width: 160,
      height: 80,
      ports: [{ id: 'i1', direction: 'in', side: 'left' }],
    },
    {
      id: 'c',
      label: 'Backward Target',
      x: -220,
      y: 160,
      width: 160,
      height: 80,
      ports: [{ id: 'i1', direction: 'in', side: 'left' }],
    },
  ];

  it('evenly spaces multiple ports on the same node side', () => {
    const p1 = resolvePortAnchor(nodes[0]!, 'o1', 'right');
    const p2 = resolvePortAnchor(nodes[0]!, 'o2', 'right');
    expect(p1).toEqual({ nodeId: 'a', portId: 'o1', side: 'right', x: 160, y: 30 });
    expect(p2).toEqual({ nodeId: 'a', portId: 'o2', side: 'right', x: 160, y: 60 });
  });

  it('routes straight, bezier, and orthogonal (forward + wrap-around) edges with midpoints', () => {
    const edges: FlowEdge[] = [
      { id: 's', sourceNodeId: 'a', sourcePortId: 'o1', targetNodeId: 'b', targetPortId: 'i1', routing: 'straight' },
      { id: 'bz', sourceNodeId: 'a', sourcePortId: 'o1', targetNodeId: 'b', targetPortId: 'i1', routing: 'bezier' },
      { id: 'ort', sourceNodeId: 'a', sourcePortId: 'o2', targetNodeId: 'b', targetPortId: 'i1', routing: 'orthogonal' },
      { id: 'wrap', sourceNodeId: 'a', sourcePortId: 'o2', targetNodeId: 'c', targetPortId: 'i1', routing: 'orthogonal' },
    ];

    const routed = routeAllFlowEdges(nodes, edges, { direction: 'LR' });
    expect(routed).toHaveLength(4);

    expect(routed[0]!.svgPath).toBe('M 160 30 L 300 100');
    expect(routed[0]!.labelPosition).toEqual({ x: 230, y: 65 });

    expect(routed[1]!.svgPath.startsWith('M 160 30 C ')).toBe(true);
    expect(routed[1]!.points).toHaveLength(4);

    expect(routed[2]!.svgPath.startsWith('M 160 60 L ')).toBe(true);
    expect(routed[2]!.points).toHaveLength(6);

    expect(routed[3]!.points).toHaveLength(6);

    const direct = routeFlowEdge(
      { id: 'd', sourceNodeId: 'a', targetNodeId: 'b', routing: 'bezier' },
      { nodeId: 'a', side: 'bottom', x: 50, y: 90 },
      { nodeId: 'b', side: 'top', x: 200, y: 220 }
    );
    expect(direct.labelPosition.x).toBeCloseTo(125, 4);
  });

  it('allocates distinct anchors for opposite-direction ports sharing the same side (F15)', () => {
    const node: FlowNode = {
      id: 'top-both',
      label: 'Shared Side',
      x: 0,
      y: 0,
      width: 180,
      height: 64,
      ports: [
        { id: 'in-top', direction: 'in', side: 'top' },
        { id: 'out-top', direction: 'out', side: 'top' },
      ],
    };
    const inAnchor = resolvePortAnchor(node, 'in-top', 'top', 180, 64, 'LR');
    const outAnchor = resolvePortAnchor(node, 'out-top', 'top', 180, 64, 'LR');

    expect(inAnchor).toEqual({ nodeId: 'top-both', portId: 'in-top', side: 'top', x: 60, y: 0 });
    expect(outAnchor).toEqual({ nodeId: 'top-both', portId: 'out-top', side: 'top', x: 120, y: 0 });
    expect(inAnchor.x).not.toBe(outAnchor.x);
  });

  it('avoids unrelated obstacles on orthogonal routes, separates parallel and reverse edges, supports waypoints, and matches SVG export (FL15.6)', () => {
    const graphNodes: FlowNode[] = [
      { id: 'src', label: 'Source', x: 0, y: 100, width: 140, height: 64 },
      { id: 'blocker', label: 'Blocker', x: 210, y: 60, width: 140, height: 140 },
      { id: 'dst', label: 'Target', x: 420, y: 100, width: 140, height: 64 },
    ];
    const edges: FlowEdge[] = [
      { id: 'bypass', sourceNodeId: 'src', targetNodeId: 'dst', routing: 'orthogonal', label: 'Bypass' },
    ];

    const routed = routeAllFlowEdges(graphNodes, edges, { direction: 'LR' });
    expect(routed).toHaveLength(1);
    const pts = routed[0]!.points;
    expect(pts.length).toBeGreaterThanOrEqual(4);

    // Confirm no segment cuts through the blocker node rectangle
    const bx1 = 210;
    const by1 = 60;
    const bx2 = 350;
    const by2 = 200;
    for (let i = 1; i < pts.length - 2; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const segMinX = Math.min(a.x, b.x);
      const segMaxX = Math.max(a.x, b.x);
      const segMinY = Math.min(a.y, b.y);
      const segMaxY = Math.max(a.y, b.y);
      const overlapsInterior = segMaxX > bx1 + 1 && segMinX < bx2 - 1 && segMaxY > by1 + 1 && segMinY < by2 - 1;
      expect(overlapsInterior).toBe(false);
    }

    // Moving blocker out of the way reroutes back to a direct unobstructed path
    const movedNodes = graphNodes.map((n) => (n.id === 'blocker' ? { ...n, y: 360 } : n));
    const afterMove = routeAllFlowEdges(movedNodes, edges, { direction: 'LR' });
    expect(afterMove[0]!.svgPath).not.toBe(routed[0]!.svgPath);

    // Reverse and parallel edges get distinct paths and label positions
    const pairNodes: FlowNode[] = [
      { id: 'p1', label: 'P1', x: 0, y: 100, width: 140, height: 64 },
      { id: 'p2', label: 'P2', x: 320, y: 100, width: 140, height: 64 },
    ];
    const reverseEdges: FlowEdge[] = [
      { id: 'fwd', sourceNodeId: 'p1', targetNodeId: 'p2', routing: 'orthogonal', label: 'Fwd' },
      { id: 'rev', sourceNodeId: 'p2', targetNodeId: 'p1', routing: 'orthogonal', label: 'Rev' },
    ];
    const pairRouted = routeAllFlowEdges(pairNodes, reverseEdges, { direction: 'LR' });
    expect(pairRouted[0]!.svgPath).not.toBe(pairRouted[1]!.svgPath);
    expect(
      Math.hypot(
        pairRouted[0]!.labelPosition.x - pairRouted[1]!.labelPosition.x,
        pairRouted[0]!.labelPosition.y - pairRouted[1]!.labelPosition.y
      )
    ).toBeGreaterThan(10);

    // Manual waypoints pass explicitly through requested bend coordinates and match SVG output
    const bentEdge: FlowEdge = {
      id: 'bent',
      sourceNodeId: 'p1',
      targetNodeId: 'p2',
      routing: 'orthogonal',
      waypoints: [{ x: 230, y: 260 }],
    };
    const bentRouted = routeAllFlowEdges(pairNodes, [bentEdge], { direction: 'LR' });
    expect(bentRouted[0]!.points.some((p) => p.x === 230 && p.y === 260)).toBe(true);
    const svg = buildFlowSvgMarkup({ nodes: pairNodes, edges: [bentEdge] }, { direction: 'LR' });
    expect(svg).toContain(`d="${bentRouted[0]!.svgPath}"`);
  });
});
