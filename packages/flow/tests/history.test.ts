import { describe, expect, it } from 'vitest';
import {
  FlowHistoryStack,
  buildFlowSvgMarkup,
  computeAlignmentGuides,
  defaultFlowMessages,
  type FlowNode,
} from '../src/index.js';

describe('FlowHistoryStack', () => {
  const snap = (x: number) => ({
    nodes: [{ id: 'a', label: 'A', x, y: 0 }],
    edges: [],
    groups: [],
  });

  it('supports undo, redo, discardLast, and bounded depth', () => {
    const history = new FlowHistoryStack(2);
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);

    history.push(snap(10));
    history.push(snap(20));
    history.push(snap(30));
    expect(history.size().past).toBe(2);

    const undone = history.undo(snap(40));
    expect(undone?.nodes[0]?.x).toBe(30);
    expect(history.canRedo()).toBe(true);

    const redone = history.redo(undone!);
    expect(redone?.nodes[0]?.x).toBe(40);

    history.discardLast();
    expect(history.size().past).toBe(1);
  });

  it('preserves direction and diagramKind across undo and redo snapshots (F07)', () => {
    const history = new FlowHistoryStack(10);
    history.push({
      nodes: [{ id: 'a', label: 'A', x: 0, y: 0 }],
      edges: [],
      groups: [],
      direction: 'LR',
      diagramKind: 'flow',
    });

    const undone = history.undo({
      nodes: [],
      edges: [],
      groups: [],
      direction: 'TB',
      diagramKind: 'timeline',
      timeline: {
        sections: [{ id: 's1', title: 'S1', periods: [{ id: 'p1', label: '2026', events: ['Launch'] }] }],
      },
    });
    expect(undone?.direction).toBe('LR');
    expect(undone?.diagramKind).toBe('flow');

    const redone = history.redo(undone!);
    expect(redone?.direction).toBe('TB');
    expect(redone?.diagramKind).toBe('timeline');
  });

  it('preserves redo stack when a tentative drag is discarded on cancel (F20)', () => {
    const history = new FlowHistoryStack(10);
    history.push(snap(10));
    const undone = history.undo(snap(20))!;
    expect(undone.nodes[0]?.x).toBe(10);
    expect(history.canRedo()).toBe(true);

    // Tentative push during interrupted drag followed by discardLast restores redo stack
    history.pushTentative(undone);
    history.discardLast();
    expect(history.canRedo()).toBe(true);
    expect(history.redo(undone)?.nodes[0]?.x).toBe(20);
  });
});

describe('computeAlignmentGuides', () => {
  it('snaps within threshold to stationary node centers and edges', () => {
    const nodes: FlowNode[] = [
      { id: 'n1', label: 'Source', x: 100, y: 100, width: 180, height: 72 },
      { id: 'n2', label: 'Moving', x: 104, y: 240, width: 180, height: 72 },
    ];
    const res = computeAlignmentGuides(new Set(['n2']), nodes, 6);
    expect(res.dx).toBe(-4);
    expect(res.guides.some((g) => g.orientation === 'vertical' && g.position === 100)).toBe(true);
  });
});

describe('buildFlowSvgMarkup (SSR-safe)', () => {
  it('generates standalone SVG markup in node without DOM globals', () => {
    expect(defaultFlowMessages.toolbarLabel).toBe('Flow canvas controls');
    const svg = buildFlowSvgMarkup(
      {
        nodes: [
          {
            id: 'a',
            label: 'Start & Parse',
            type: 'source',
            x: 20,
            y: 40,
            ports: [{ id: 'out', direction: 'out' }],
          },
          {
            id: 'b',
            label: 'Sink',
            x: 280,
            y: 40,
            ports: [{ id: 'in', direction: 'in' }],
          },
        ],
        edges: [
          {
            id: 'e1',
            sourceNodeId: 'a',
            sourcePortId: 'out',
            targetNodeId: 'b',
            targetPortId: 'in',
            label: 'rows',
          },
        ],
        groups: [{ id: 'g1', label: 'Pipeline' }],
      },
      { direction: 'LR', theme: 'dark', title: 'Test Pipeline' }
    );
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain('Start &amp; Parse');
    expect(svg).toContain('data-edge-id="e1"');
    expect(svg).toContain('#0f172a');
  });

  it('preserves Date objects across FlowHistoryStack push/undo/redo snapshots (FL14.4/FL14.5)', () => {
    const history = new FlowHistoryStack(100);
    const createdAt = new Date('2026-02-01T00:00:00.000Z');
    history.push({
      nodes: [{ id: 'a', label: 'A', x: 10, y: 20, data: { createdAt } }],
      edges: [],
      groups: [],
    });
    const undone = history.undo({
      nodes: [{ id: 'a', label: 'A', x: 40, y: 20, data: { createdAt } }],
      edges: [],
      groups: [],
    });
    expect(undone?.nodes[0]?.data?.createdAt).toBeInstanceOf(Date);
    expect((undone?.nodes[0]?.data?.createdAt as Date).toISOString()).toBe('2026-02-01T00:00:00.000Z');
  });
});
