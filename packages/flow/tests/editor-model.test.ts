import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FLOW_PALETTE_ITEMS,
  FLOW_CARDINALITY_PRESETS,
  PallattuFlowEditor,
  PallattuFlowEditorElement,
  createFlowEditor,
  createNodeFromPaletteItem,
  detectCardinalityPresetId,
  extractDslError,
  mergeParsedDslWithVisualState,
  registerPallattuFlowEditorElement,
} from '../src/entries/editor.js';
import { FlowDslError, parseFlowDsl } from '../src/dsl.js';
import { validateFlowGraph } from '../src/validate.js';
import type { FlowEdge, FlowGraphConfig, FlowNode } from '../src/types.js';

describe('@pallattu/flow/editor pure model & SSR safety', () => {
  it('creates unique, snapped, collision-free nodes from palette items', () => {
    const gateway = DEFAULT_FLOW_PALETTE_ITEMS.find((i) => i.id === 'icon-gateway')!;
    const entity = DEFAULT_FLOW_PALETTE_ITEMS.find((i) => i.id === 'model-entity')!;

    const existing: FlowNode[] = [
      { id: 'gateway_1', label: 'Existing', x: 96, y: 96 },
    ];

    const created = createNodeFromPaletteItem(gateway, existing, { x: 100, y: 100 }, 16);
    expect(created.id).toBe('gateway_2');
    expect(created.x % 16).toBe(0);
    expect(created.y % 16).toBe(0);
    expect(Math.abs(created.x - 96) >= 12 || Math.abs(created.y - 96) >= 12).toBe(true);
    expect(created.icon).toBe('gateway');
    expect(created.ports?.length).toBe(2);

    const entityNode = createNodeFromPaletteItem(entity, [created], { x: 240, y: 120 }, 16);
    expect(entityNode.shape).toBe('entity');
    expect(entityNode.fields?.[0]?.key).toBe('PK');
  });

  it('preserves visual coordinates, colors, icons, stereotypes, and ports across valid DSL merges', () => {
    const previous: FlowGraphConfig = {
      schemaVersion: 1,
      direction: 'LR',
      nodes: [
        {
          id: 'api',
          label: 'API Gateway',
          x: 112,
          y: 224,
          color: '#2563eb',
          icon: 'gateway',
          stereotype: 'edge',
          subtitle: 'v2',
          ports: [{ id: 'out', direction: 'out' }],
        },
        {
          id: 'db',
          label: 'Orders DB',
          x: 432,
          y: 224,
          shape: 'cylinder',
          color: '#0891b2',
          icon: 'db',
        },
      ],
      edges: [
        {
          id: 'edge-api-db',
          sourceNodeId: 'api',
          sourcePortId: 'out',
          targetNodeId: 'db',
          routing: 'orthogonal',
        },
      ],
    };

    const parsedFromDsl: FlowGraphConfig = {
      schemaVersion: 1,
      direction: 'LR',
      nodes: [
        { id: 'api', label: 'Public Gateway', shape: 'rounded', x: 0, y: 0 },
        { id: 'db', label: 'Orders DB', shape: 'cylinder', x: 0, y: 0 },
        { id: 'cache', label: 'Redis Cache', shape: 'rounded', x: 300, y: 80 },
      ],
      edges: [
        { id: 'e-1', sourceNodeId: 'api', targetNodeId: 'db', label: 'queries' },
        { id: 'e-2', sourceNodeId: 'api', targetNodeId: 'cache' },
      ],
    };

    const merged = mergeParsedDslWithVisualState(parsedFromDsl, previous);
    const mergedApi = merged.nodes.find((n) => n.id === 'api')!;
    const mergedCache = merged.nodes.find((n) => n.id === 'cache')!;
    const mergedEdge = merged.edges[0]!;

    expect(mergedApi.label).toBe('Public Gateway');
    expect(mergedApi.x).toBe(112);
    expect(mergedApi.y).toBe(224);
    expect(mergedApi.color).toBe('#2563eb');
    expect(mergedApi.icon).toBe('gateway');
    expect(mergedApi.stereotype).toBe('edge');
    expect(mergedApi.subtitle).toBe('v2');
    expect(mergedApi.ports).toEqual([{ id: 'out', direction: 'out' }]);

    expect(mergedCache.x).toBe(300);
    expect(mergedCache.y).toBe(80);
    expect(mergedEdge.id).toBe('edge-api-db');
    expect(mergedEdge.routing).toBe('orthogonal');
    expect(mergedEdge.sourcePortId).toBe('out');
    expect(mergedEdge.label).toBe('queries');
  });

  it('detects relationship cardinality presets and formats DSL errors cleanly', () => {
    const erPreset = FLOW_CARDINALITY_PRESETS.find((p) => p.id === 'one-to-zero-or-many')!;
    const edge: FlowEdge = {
      id: 'e1',
      sourceNodeId: 'customers',
      targetNodeId: 'orders',
      markerStart: erPreset.markerStart,
      markerEnd: erPreset.markerEnd,
      lineStyle: erPreset.lineStyle,
    };
    expect(detectCardinalityPresetId(edge)).toBe('one-to-zero-or-many');
    expect(detectCardinalityPresetId({ ...edge, markerEnd: 'lollipop' })).toBe('custom');

    const dslErr = new FlowDslError('Unknown arrow token', 4, 12, 'DSL_SYNTAX_ERROR');
    expect(extractDslError(dslErr)).toEqual({
      message: 'Line 4:12: Unknown arrow token',
      line: 4,
      column: 12,
      code: 'DSL_SYNTAX_ERROR',
    });
  });

  it('imports @pallattu/flow/editor and custom element helpers safely in Node SSR without DOM globals', () => {
    expect(typeof PallattuFlowEditor).toBe('function');
    expect(typeof createFlowEditor).toBe('function');
    expect(typeof PallattuFlowEditorElement).toBe('function');
    expect(() => registerPallattuFlowEditorElement()).not.toThrow();
  });

  it('allocates unique edge IDs when shifting edges in DSL (F01)', () => {
    const initial = parseFlowDsl('flow LR\na --> b\nb --> c').config;
    const edited = parseFlowDsl('flow LR\nb --> c\nc --> d').config;
    const merged = mergeParsedDslWithVisualState(edited, initial);

    expect(merged.edges).toHaveLength(2);
    const ids = merged.edges.map((e) => e.id);
    expect(new Set(ids).size).toBe(2);
    expect(merged.edges[0]).toMatchObject({ sourceNodeId: 'b', targetNodeId: 'c', id: 'e2' });
    expect(merged.edges[1]).toMatchObject({ sourceNodeId: 'c', targetNodeId: 'd' });
    expect(merged.edges[1]!.id).not.toBe('e2');
    expect(validateFlowGraph(merged).valid).toBe(true);
  });

  it('preserves routing, host data, custom ports, and parallel links across DSL merges (F02)', () => {
    const previous: FlowGraphConfig = {
      schemaVersion: 1,
      direction: 'LR',
      nodes: [
        {
          id: 'a',
          label: 'Alpha',
          x: 40,
          y: 80,
          ports: [
            { id: 'out-1', direction: 'out', side: 'right' },
            { id: 'out-2', direction: 'out', side: 'bottom' },
          ],
          data: { owner: 'platform', nested: { tier: 1 } },
        },
        {
          id: 'b',
          label: 'Beta',
          x: 320,
          y: 80,
          ports: [
            { id: 'in-1', direction: 'in', side: 'left' },
            { id: 'in-2', direction: 'in', side: 'top' },
          ],
          data: { critical: true },
        },
      ],
      edges: [
        {
          id: 'e1',
          sourceNodeId: 'a',
          sourcePortId: 'out-1',
          targetNodeId: 'b',
          targetPortId: 'in-1',
          label: 'primary',
          routing: 'orthogonal',
          data: { latencyMs: 12 },
        },
        {
          id: 'e2',
          sourceNodeId: 'a',
          sourcePortId: 'out-2',
          targetNodeId: 'b',
          targetPortId: 'in-2',
          label: 'secondary',
          routing: 'straight',
          data: { backup: true },
        },
      ],
    };

    const parsed = parseFlowDsl('flow LR\na -->|primary-edited| b\na -->|secondary| b').config;
    const merged = mergeParsedDslWithVisualState(parsed, previous);

    expect(merged.nodes[0]?.data).toEqual({ owner: 'platform', nested: { tier: 1 } });
    expect(merged.nodes[1]?.data).toEqual({ critical: true });
    expect(merged.edges).toHaveLength(2);

    const editedPrimary = merged.edges.find((e) => e.label === 'primary-edited')!;
    const unchangedSecondary = merged.edges.find((e) => e.label === 'secondary')!;

    expect(editedPrimary.id).toBe('e1');
    expect(editedPrimary.routing).toBe('orthogonal');
    expect(editedPrimary.sourcePortId).toBe('out-1');
    expect(editedPrimary.targetPortId).toBe('in-1');
    expect(editedPrimary.data).toEqual({ latencyMs: 12 });

    expect(unchangedSecondary.id).toBe('e2');
    expect(unchangedSecondary.routing).toBe('straight');
    expect(unchangedSecondary.sourcePortId).toBe('out-2');
    expect(unchangedSecondary.targetPortId).toBe('in-2');
    expect(unchangedSecondary.data).toEqual({ backup: true });
  });

  it('respects snapToGrid: false when creating nodes from palette items (F21)', () => {
    const rectItem = DEFAULT_FLOW_PALETTE_ITEMS.find((i) => i.id === 'shape-rect')!;
    const unsnapped = createNodeFromPaletteItem(rectItem, [], { x: 23, y: 39 }, 16, false);
    expect(unsnapped.x).toBe(23);
    expect(unsnapped.y).toBe(39);

    const snapped = createNodeFromPaletteItem(rectItem, [], { x: 23, y: 39 }, 16, true);
    expect(snapped.x).toBe(16);
    expect(snapped.y).toBe(32);
  });

  it('preserves locked state and pinned coordinates across DSL edits and direction changes (FL14.3)', () => {
    const previous: FlowGraphConfig = {
      schemaVersion: 1,
      direction: 'LR',
      nodes: [
        { id: 'pin', label: 'Pinned', x: 128, y: 64, locked: true },
        { id: 'b', label: 'Step B', x: 320, y: 64 },
      ],
      edges: [{ id: 'e1', sourceNodeId: 'pin', targetNodeId: 'b' }],
    };

    const parsed = parseFlowDsl('flow TB\npin["Pinned Updated"] --> b\nb --> c').config;
    const merged = mergeParsedDslWithVisualState(parsed, previous);
    const mergedPin = merged.nodes.find((n) => n.id === 'pin')!;

    expect(merged.direction).toBe('TB');
    expect(mergedPin.label).toBe('Pinned Updated');
    expect(mergedPin.locked).toBe(true);
    expect(mergedPin.x).toBe(128);
    expect(mergedPin.y).toBe(64);
  });
});
