import { describe, expect, it } from 'vitest';
import {
  computeAlignedNodes,
  computeDistributedNodes,
  computeMatchedSizeNodes,
  computeResizedNode,
} from '../src/align.js';
import type { FlowNode } from '../src/types.js';

describe('flow align, distribute, match size, and resize (FL15.8)', () => {
  const mixedNodes: FlowNode[] = [
    { id: 'n1', label: 'Start', shape: 'stadium', x: 32, y: 48, width: 128, height: 48 },
    { id: 'n2', label: 'Gateway', shape: 'diamond', x: 256, y: 128, width: 160, height: 80 },
    { id: 'n3', label: 'Process', shape: 'rect', x: 512, y: 208, width: 192, height: 64 },
    { id: 'n4', label: 'Locked', shape: 'rounded', x: 112, y: 320, width: 160, height: 64, locked: true },
  ];

  it('aligns unlocked mixed-shape nodes and skips locked nodes', () => {
    const res = computeAlignedNodes(
      mixedNodes,
      new Set(['n1', 'n2', 'n4']),
      'left',
      { snapToGrid: true, gridSize: 16 }
    );
    expect(res.skippedLockedIds).toEqual(['n4']);
    expect(res.nodes.find((n) => n.id === 'n1')?.x).toBe(32);
    expect(res.nodes.find((n) => n.id === 'n2')?.x).toBe(32);
    expect(res.nodes.find((n) => n.id === 'n4')?.x).toBe(112);
    expect(res.previewRects).toHaveLength(2);
  });

  it('distributes 3+ unlocked nodes equally with grid snapping', () => {
    const res = computeDistributedNodes(
      [
        { id: 'a', label: 'A', x: 0, y: 0, width: 128, height: 64 },
        { id: 'b', label: 'B', x: 128, y: 0, width: 128, height: 64 },
        { id: 'c', label: 'C', x: 512, y: 0, width: 128, height: 64 },
      ],
      new Set(['a', 'b', 'c']),
      'horizontal',
      { snapToGrid: true, gridSize: 16 }
    );
    expect(res.nodes.find((n) => n.id === 'b')?.x).toBe(256);
  });

  it('matches size using resolved dimensions and resizes cleanly with minimums', () => {
    const matched = computeMatchedSizeNodes(
      mixedNodes,
      new Set(['n1', 'n3', 'n4']),
      'both',
      { snapToGrid: true, gridSize: 16, referenceNodeId: 'n3' }
    );
    expect(matched.skippedLockedIds).toEqual(['n4']);
    expect(matched.nodes.find((n) => n.id === 'n1')).toMatchObject({ width: 192, height: 64 });
    expect(matched.nodes.find((n) => n.id === 'n4')).toMatchObject({ width: 160, height: 64 });

    const shrunk = computeResizedNode(mixedNodes[0]!, { width: 20, height: 10 }, { gridSize: 16 });
    expect(shrunk.node.width).toBe(64);
    expect(shrunk.node.height).toBe(40);
  });
});
