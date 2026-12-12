import { describe, expect, it } from 'vitest';
import { buildFlowSvgMarkup, parseFlowConfig } from '../src/index.js';
import { FlowDslError, parseFlowDsl, serializeFlowDsl } from '../src/dsl.js';
import { renderFlowBlockToSvg } from '../src/markdown.js';

const RUNTIME_ORDER_SNAPSHOT_DSL = `object LR
title "Checkout Order #104 Runtime Snapshot"
snapshot(order_snap, "Active Cart Transaction") {
  object order104 "order104 : Order" {
    orderId = "ORD-104"
    status = Placed
    totalUsd : number = 249.50
  }
  object item1 "item1 : LineItem" {
    sku = "SKU-PRO-1"
    qty = 2
  }
  object item2 "item2 : LineItem" {
    sku = "SKU-CFG-9"
    qty = 1
  }
}
object cust42 "cust42 : Customer" {
  tier = Enterprise
  region = "US-West"
}
object pay99 "pay99 : Payment" {
  provider = Card
  authorized = true
}
cust42 -- order104 : places
order104 *-- item1 : items
order104 *-- item2 : items
order104 --> pay99 : settledBy`;

describe('UML Object Diagrams (FL11c)', () => {
  it('parses runtime instances, attribute slots, snapshot groups, and instance links', () => {
    const parsed = parseFlowDsl(RUNTIME_ORDER_SNAPSHOT_DSL);
    expect(parsed.kind).toBe('object');
    expect(parsed.config.title).toBe('Checkout Order #104 Runtime Snapshot');
    expect(parsed.config.groups).toHaveLength(1);
    expect(parsed.config.nodes).toHaveLength(5);
    expect(parsed.config.edges).toHaveLength(4);

    const orderNode = parsed.config.nodes.find((n) => n.id === 'order104');
    expect(orderNode?.shape).toBe('object');
    expect(orderNode?.type).toBe('uml_object');
    expect(orderNode?.label).toBe('order104 : Order');
    expect(orderNode?.slots).toEqual([
      { name: 'orderId', value: '"ORD-104"' },
      { name: 'status', value: 'Placed' },
      { name: 'totalUsd', type: 'number', value: '249.50' },
    ]);

    const undirected = parsed.config.edges.find((e) => e.sourceNodeId === 'cust42');
    expect(undirected?.markerEnd).toBe('none');
    expect(undirected?.label).toBe('places');

    const compEdge = parsed.config.edges.find((e) => e.targetNodeId === 'item1');
    expect(compEdge?.markerStart).toBe('diamond');

    const navEdge = parsed.config.edges.find((e) => e.targetNodeId === 'pay99');
    expect(navEdge?.markerEnd).toBe('openArrow');
  });

  it('round-trips via serializeFlowDsl and validates slots in parseFlowConfig', () => {
    const parsed = parseFlowDsl(RUNTIME_ORDER_SNAPSHOT_DSL);
    const serialized = serializeFlowDsl(parsed.config);
    expect(serialized).toContain('object LR');
    expect(serialized).toContain('snapshot(order_snap, "Active Cart Transaction")');
    expect(serialized).toContain('object order104 "order104 : Order" {');
    expect(serialized).toContain('totalUsd : number = 249.50');
    expect(serialized).toContain('cust42 -- order104 : places');

    const reparsed = parseFlowDsl(serialized);
    expect(reparsed.kind).toBe('object');
    expect(reparsed.config.nodes).toHaveLength(5);
    expect(reparsed.config.edges).toHaveLength(4);

    expect(() =>
      parseFlowConfig(
        JSON.stringify({
          schemaVersion: 1,
          nodes: [
            {
              id: 'bad',
              label: 'bad : Thing',
              shape: 'object',
              x: 0,
              y: 0,
              slots: [{ name: '', value: '1' }],
            },
          ],
          edges: [],
        })
      )
    ).toThrowError(/Slot at index 0 requires a non-empty name/i);
  });

  it('reports actionable DSL syntax errors for malformed slots and missing targets', () => {
    expect(() =>
      parseFlowDsl(`object LR
object x : Foo {
  not_a_slot
}`)
    ).toThrowError(FlowDslError);

    expect(() =>
      parseFlowDsl(`objectDiagram TB
object a : NodeA
a -- missing_obj`)
    ).toThrowError(/unknown target object "missing_obj"/i);
  });

  it('exports light/dark SVG and Markdown SVG with underlined instance headers and slots', () => {
    const parsed = parseFlowDsl(RUNTIME_ORDER_SNAPSHOT_DSL);
    const lightSvg = buildFlowSvgMarkup(parsed.config, { theme: 'light' });
    const darkSvg = buildFlowSvgMarkup(parsed.config, { theme: 'dark' });

    expect(lightSvg).toContain('data-uml-object="true"');
    expect(lightSvg).toContain('text-decoration="underline"');
    expect(lightSvg).toContain('order104 : Order');
    expect(lightSvg).toContain('totalUsd: number = 249.50');
    expect(lightSvg).toContain('provider = Card');

    expect(darkSvg).toContain('#0f172a');
    expect(darkSvg).toContain('#f8fafc');

    const mdSvg = renderFlowBlockToSvg(RUNTIME_ORDER_SNAPSHOT_DSL, { theme: 'light' });
    expect(mdSvg).toContain('order104 : Order');
  });
});
