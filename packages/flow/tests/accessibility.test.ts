import { describe, expect, it } from 'vitest';
import {
  ALL_FLOW_SPECIAL_RENDERERS,
  buildFlowAccessibleOutline,
  buildFlowEdgeAccessibleLabel,
  buildFlowNodeAccessibleLabel,
  buildFlowPortAccessibleLabel,
  buildFlowSvgDescription,
  buildFlowSvgMarkup,
  type FlowEdge,
  type FlowNode,
} from '../src/index.js';

describe('@pallattu/flow accessibility helpers', () => {
  it('includes entity fields, class members, object slots, and lock state in node accessible labels', () => {
    const entityNode: FlowNode = {
      id: 'orders',
      label: 'Orders',
      shape: 'entity',
      type: 'table',
      locked: true,
      x: 0,
      y: 0,
      fields: [
        { name: 'id', type: 'uuid', key: 'PK' },
        { name: 'total', type: 'decimal', nullable: true },
      ],
    };
    const entityLabel = buildFlowNodeAccessibleLabel(entityNode);
    expect(entityLabel).toContain('Orders');
    expect(entityLabel).toContain('type table');
    expect(entityLabel).toContain('Locked');
    expect(entityLabel).toContain('PK id uuid');
    expect(entityLabel).toContain('total decimal nullable');

    const classNode: FlowNode = {
      id: 'svc',
      label: 'BillingService',
      shape: 'class',
      stereotype: 'service',
      x: 0,
      y: 0,
      attributes: [{ name: 'currency', type: 'string', visibility: '-', static: true }],
      methods: [{ name: 'charge', params: 'amount: number', type: 'boolean', visibility: '+' }],
    };
    const classLabel = buildFlowNodeAccessibleLabel(classNode);
    expect(classLabel).toContain('stereotype service');
    expect(classLabel).toContain('private static currency: string');
    expect(classLabel).toContain('public charge(amount: number): boolean');

    const objNode: FlowNode = {
      id: 'obj',
      label: 'invoice : Invoice',
      shape: 'object',
      x: 0,
      y: 0,
      slots: [{ name: 'status', type: 'State', value: '"paid"' }],
    };
    expect(buildFlowNodeAccessibleLabel(objNode)).toContain('status: State = "paid"');
  });

  it('includes direction, node owner, side, type, and capacity in port accessible labels', () => {
    const node: FlowNode = {
      id: 'etl',
      label: 'Transform',
      x: 0,
      y: 0,
      ports: [
        {
          id: 'out-rows',
          label: 'Validated Rows',
          direction: 'out',
          side: 'right',
          dataType: 'table',
          maxConnections: 1,
        },
      ],
    };
    const portLabel = buildFlowPortAccessibleLabel(node, node.ports![0]!);
    expect(portLabel).toContain('out port Validated Rows');
    expect(portLabel).toContain('on Transform');
    expect(portLabel).toContain('right side');
    expect(portLabel).toContain('type table');
    expect(portLabel).toContain('max 1 connection');
  });

  it('preserves default edge label format and enriches relationship cardinality and ports', () => {
    const nodes: FlowNode[] = [
      {
        id: 'c',
        label: 'Customer',
        x: 0,
        y: 0,
        ports: [{ id: 'out', label: 'Orders Out', direction: 'out', dataType: 'relation' }],
      },
      {
        id: 'o',
        label: 'Order',
        x: 240,
        y: 0,
        ports: [{ id: 'in', label: 'Customer In', direction: 'in', dataType: 'relation' }],
      },
    ];
    const byId = new Map(nodes.map((n) => [n.id, n]));

    const simpleEdge: FlowEdge = { id: 'e1', sourceNodeId: 'c', targetNodeId: 'o', label: 'rows' };
    expect(buildFlowEdgeAccessibleLabel(simpleEdge, byId)).toBe(
      'rows: Connection from Customer to Order'
    );

    const erEdge: FlowEdge = {
      id: 'e2',
      sourceNodeId: 'c',
      sourcePortId: 'out',
      targetNodeId: 'o',
      targetPortId: 'in',
      label: 'places',
      sourceLabel: '1',
      targetLabel: '0..*',
      markerStart: 'one',
      markerEnd: 'zeroOrMany',
    };
    const erLabel = buildFlowEdgeAccessibleLabel(erEdge, byId);
    expect(erLabel).toContain('places: Connection from Customer');
    expect(erLabel).toContain('out port Orders Out');
    expect(erLabel).toContain('one (1)');
    expect(erLabel).toContain('in port Customer In');
    expect(erLabel).toContain('zero or many (0..*)');
  });

  it('builds ordered accessible outlines and SVG descriptions for standard and specialized diagrams', () => {
    const standardSvg = buildFlowSvgMarkup(
      {
        nodes: [
          { id: 'c', label: 'Customer', shape: 'entity', x: 40, y: 40, fields: [{ name: 'id', key: 'PK' }] },
          { id: 'o', label: 'Order', shape: 'entity', x: 300, y: 40, fields: [{ name: 'id', key: 'PK' }] },
        ],
        edges: [
          {
            id: 'e1',
            sourceNodeId: 'c',
            targetNodeId: 'o',
            label: 'places',
            markerStart: 'one',
            markerEnd: 'many',
            sourceLabel: '1',
            targetLabel: '1..*',
          },
        ],
      },
      { direction: 'LR', title: 'Commerce ER' }
    );
    expect(standardSvg).toContain('<title id="pf-svg-title">Commerce ER</title>');
    expect(standardSvg).toContain('<desc id="pf-svg-desc">Flow diagram (left to right) with 2 nodes, 1 connection');
    expect(standardSvg).toContain('aria-describedby="pf-svg-desc"');

    const seqInput = {
      nodes: [],
      edges: [],
      sequence: {
        participants: [
          { id: 'web', label: 'Web App', kind: 'actor' as const },
          { id: 'api', label: 'Orders API', kind: 'service' as const },
        ],
        messages: [
          { id: 'm1', from: 'web', to: 'api', label: 'POST /orders', style: 'sync' as const },
          { id: 'm2', from: 'api', to: 'web', label: '201 Created', style: 'reply' as const },
        ],
      },
    };
    const outline = buildFlowAccessibleOutline(seqInput);
    expect(outline.kind).toBe('sequence');
    expect(outline.sections[0]?.title).toBe('Participants');
    expect(outline.sections[0]?.items).toEqual(['Web App (actor)', 'Orders API (service)']);
    expect(outline.sections[1]?.ordered).toBe(true);
    expect(outline.sections[1]?.items[0]).toContain('1. Web App to Orders API (synchronous call): POST /orders');
    expect(outline.sections[1]?.items[1]).toContain('2. Orders API to Web App (reply): 201 Created');

    const seqSvg = buildFlowSvgMarkup(seqInput, { renderers: ALL_FLOW_SPECIAL_RENDERERS, title: 'Checkout Sequence' });
    expect(seqSvg).toContain('<title id="pf-svg-title">Checkout Sequence</title>');
    expect(seqSvg).toContain('<desc id="pf-svg-desc">Sequence diagram with 2 participants and 2 messages.');

    const timelineDesc = buildFlowSvgDescription({
      nodes: [],
      edges: [],
      timeline: {
        title: 'Launch',
        sections: [{ id: 's1', title: 'Q1', periods: [{ id: 'p1', label: 'Jan', events: ['Alpha'] }] }],
      },
    });
    expect(timelineDesc).toContain('Launch: Timeline with 1 sections and 1 periods');
  });
});
