import { describe, expect, it } from 'vitest';
import {
  extractFlowClipboardSelection,
  instantiateFlowClipboardPaste,
} from '../src/clipboard.js';
import type { FlowEdge, FlowNode } from '../src/types.js';

describe('flow clipboard copy/paste/duplicate (FL15.4)', () => {
  const nodes: FlowNode[] = [
    {
      id: 'n1',
      label: 'Locked Source',
      locked: true,
      x: 48,
      y: 80,
      ports: [{ id: 'out', label: 'Out', direction: 'out', dataType: 'json' }],
      data: { tier: 'gold' },
    },
    {
      id: 'n2',
      label: 'Transform',
      x: 240,
      y: 112,
      ports: [
        { id: 'in', label: 'In', direction: 'in', dataType: 'json' },
        { id: 'out', label: 'Out', direction: 'out', dataType: 'json' },
      ],
    },
    {
      id: 'n3',
      label: 'External Sink',
      x: 480,
      y: 80,
      ports: [{ id: 'in', label: 'In', direction: 'in', dataType: 'json' }],
    },
  ];
  const edges: FlowEdge[] = [
    { id: 'e_internal', sourceNodeId: 'n1', sourcePortId: 'out', targetNodeId: 'n2', targetPortId: 'in', label: 'internal' },
    { id: 'e_external', sourceNodeId: 'n2', sourcePortId: 'out', targetNodeId: 'n3', targetPortId: 'in', label: 'external' },
  ];

  it('copies selected nodes with internal links, preserves relative geometry & metadata, unlocks copies, and excludes external edges', () => {
    const payload = extractFlowClipboardSelection(nodes, edges, new Set(['n1', 'n2']));
    expect(payload).not.toBeNull();
    expect(payload!.nodes.map((n) => n.id)).toEqual(['n1', 'n2']);
    expect(payload!.edges.map((e) => e.id)).toEqual(['e_internal']);

    const p1 = instantiateFlowClipboardPaste(payload!, nodes, edges, { gridSize: 16, snapToGrid: true });
    expect(p1.nodes).toHaveLength(2);
    expect(p1.edges).toHaveLength(1);
    expect(p1.nodes[0]!.id).toBe('n1-copy');
    expect(p1.nodes[1]!.id).toBe('n2-copy');
    expect(p1.nodes[0]!.locked).toBeUndefined();
    expect(p1.nodes[0]!.data).toEqual({ tier: 'gold' });
    expect(p1.nodes[0]!.ports).toHaveLength(1);
    expect(p1.nodes[1]!.x - p1.nodes[0]!.x).toBe(240 - 48);
    expect(p1.nodes[1]!.y - p1.nodes[0]!.y).toBe(112 - 80);
    expect(p1.edges[0]!.id).toBe('e_internal-copy');
    expect(p1.edges[0]!.sourceNodeId).toBe('n1-copy');
    expect(p1.edges[0]!.targetNodeId).toBe('n2-copy');

    // Second paste allocates non-colliding IDs and larger offset
    const p2 = instantiateFlowClipboardPaste(
      { ...payload!, pasteCount: p1.nextPasteCount },
      [...nodes, ...p1.nodes],
      [...edges, ...p1.edges],
      { gridSize: 16, snapToGrid: true }
    );
    expect(p2.nodes.map((n) => n.id)).toEqual(['n1-copy-2', 'n2-copy-2']);
    expect(p2.nodes[0]!.x).toBeGreaterThan(p1.nodes[0]!.x);
  });
});
