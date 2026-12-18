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
import { FlowDslError } from '../src/dsl.js';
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
});
