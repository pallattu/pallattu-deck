import { describe, expect, it } from 'vitest';
import { searchFlowNodes, traceFlowDependencies } from '../src/search.js';
import type { FlowEdge, FlowNode } from '../src/types.js';

describe('flow search and dependency tracing (FL15.3)', () => {
  const nodes: FlowNode[] = [
    {
      id: 'api_gw',
      label: 'API Gateway',
      type: 'ingress',
      x: 40,
      y: 80,
      ports: [{ id: 'out', label: 'HTTP Out', direction: 'out', dataType: 'json' }],
    },
    {
      id: 'orders_tbl',
      label: 'Orders Entity',
      type: 'entity',
      shape: 'entity',
      x: 280,
      y: 80,
      fields: [
        { name: 'order_id', type: 'uuid', key: 'PK' },
        { name: 'customer_email', type: 'string', key: 'UK' },
      ],
    },
    {
      id: 'billing_svc',
      label: 'Billing Service',
      type: 'service',
      x: 520,
      y: 80,
    },
    {
      id: 'audit_isolated',
      label: 'Standalone Audit',
      type: 'audit',
      x: 280,
      y: 260,
    },
  ];

  const edges: FlowEdge[] = [
    { id: 'e1', sourceNodeId: 'api_gw', targetNodeId: 'orders_tbl', label: 'writes' },
    { id: 'e2', sourceNodeId: 'orders_tbl', targetNodeId: 'billing_svc', label: 'triggers' },
    // Back edge creating a cycle between billing_svc and api_gw
    { id: 'e3', sourceNodeId: 'billing_svc', targetNodeId: 'api_gw', label: 'webhook' },
  ];

  it('searches by ID, label, type, ER field, and port case-insensitively', () => {
    expect(searchFlowNodes(nodes, 'API_GW').map((m) => m.nodeId)).toEqual(['api_gw']);
    expect(searchFlowNodes(nodes, 'customer_email')).toEqual([
      { nodeId: 'orders_tbl', label: 'Orders Entity', type: 'entity', matchedIn: ['fields'] },
    ]);
    expect(searchFlowNodes(nodes, 'service').map((m) => m.nodeId)).toEqual(['billing_svc']);
    expect(searchFlowNodes(nodes, 'http out').map((m) => m.nodeId)).toEqual(['api_gw']);
    expect(searchFlowNodes(nodes, 'does-not-exist')).toEqual([]);
    expect(searchFlowNodes(nodes, '   ')).toEqual([]);
  });

  it('traces incoming, outgoing, and bidirectional dependencies safely across cycles and disconnected nodes', () => {
    const out = traceFlowDependencies(nodes, edges, 'api_gw', 'outgoing');
    expect(out.nodeIds).toEqual(['api_gw', 'orders_tbl', 'billing_svc']);
    expect(out.edgeIds).toEqual(['e1', 'e2', 'e3']);
    expect(out.summaryText).toContain('API Gateway -> Orders Entity (writes)');

    const inc = traceFlowDependencies(nodes, edges, 'billing_svc', 'incoming');
    expect(inc.nodeIds).toEqual(['billing_svc', 'orders_tbl', 'api_gw']);
    expect(inc.edgeIds).toEqual(['e2', 'e1', 'e3']);

    const isolated = traceFlowDependencies(nodes, edges, 'audit_isolated', 'both');
    expect(isolated.nodeIds).toEqual(['audit_isolated']);
    expect(isolated.edgeIds).toEqual([]);
    expect(isolated.summaryText).toContain('No connections for Standalone Audit');
  });
});
