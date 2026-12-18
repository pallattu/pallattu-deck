import { describe, expect, it } from 'vitest';
import { buildFlowSvgMarkup } from '../src/export-svg.js';
import { cloneFlowSnapshot } from '../src/ui-types.js';
import {
  FLOW_SCHEMA_VERSION,
  FlowConfigError,
  cloneFlowConfig,
  parseFlowConfig,
  previewFlowJsonImport,
  serializeFlowConfig,
} from '../src/serialize.js';
import type { FlowGraphConfig } from '../src/types.js';

describe('flow serialization, cloning, and SSR safety', () => {
  it('preserves functions and Dates in cloneFlowConfig and cloneFlowSnapshot while rejecting unsupported values by default on JSON save (FL14.5)', () => {
    const compute = (x: number) => x * 2;
    const updatedAt = new Date('2026-01-15T12:00:00.000Z');
    const config: FlowGraphConfig = {
      schemaVersion: FLOW_SCHEMA_VERSION,
      id: 'etl-pipeline',
      direction: 'LR',
      nodes: [
        { id: 'n1', label: 'Source', x: 20, y: 40, data: { compute, updatedAt, tags: ['core'] } },
        { id: 'n2', label: 'Target', x: 280, y: 40 },
      ],
      edges: [{ id: 'e1', sourceNodeId: 'n1', targetNodeId: 'n2', routing: 'orthogonal' }],
    };

    const cloned = cloneFlowConfig(config);
    expect(cloned).not.toBe(config);
    expect(cloned.nodes[0]?.data?.compute).toBe(compute);
    expect(cloned.nodes[0]?.data?.updatedAt).toBeInstanceOf(Date);
    expect(cloned.nodes[0]?.data?.updatedAt).not.toBe(updatedAt);
    expect((cloned.nodes[0]?.data?.updatedAt as Date).toISOString()).toBe('2026-01-15T12:00:00.000Z');

    const snapped = cloneFlowSnapshot({
      nodes: config.nodes,
      edges: config.edges,
      groups: [],
    });
    expect(snapped.nodes[0]?.data?.compute).toBe(compute);
    expect(snapped.nodes[0]?.data?.updatedAt).toBeInstanceOf(Date);
    expect((snapped.nodes[0]?.data?.updatedAt as Date).toISOString()).toBe('2026-01-15T12:00:00.000Z');

    // Default strict save rejects unsupported values with actionable field paths before altering data
    try {
      serializeFlowConfig(config);
      throw new Error('Expected FlowConfigError for unsupported Date and function metadata');
    } catch (err) {
      expect(err).toBeInstanceOf(FlowConfigError);
      const issues = (err as FlowConfigError).issues;
      expect(issues.some((i) => i.path === 'nodes[0].data.compute' && i.code === 'UNSUPPORTED_VALUE')).toBe(true);
      expect(issues.some((i) => i.path === 'nodes[0].data.updatedAt' && i.code === 'UNSUPPORTED_VALUE')).toBe(true);
    }

    // Opt-in strip mode omits functions when requested
    const strippedJson = serializeFlowConfig(config, { onUnsupported: 'strip' });
    const parsedStripped = parseFlowConfig(strippedJson);
    expect(parsedStripped.id).toBe('etl-pipeline');
    expect(parsedStripped.nodes[0]?.data?.compute).toBeUndefined();
    expect(parsedStripped.edges[0]?.routing).toBe('orthogonal');

    // JSON-safe metadata round-trips losslessly
    const jsonSafe: FlowGraphConfig = {
      schemaVersion: FLOW_SCHEMA_VERSION,
      id: 'etl-safe',
      direction: 'LR',
      nodes: [
        {
          id: 'n1',
          label: 'Source',
          x: 20,
          y: 40,
          data: { count: 42, active: true, note: null, nested: { owner: 'data-eng', tags: ['a', 'b'] } },
        },
        { id: 'n2', label: 'Target', x: 280, y: 40 },
      ],
      edges: [{ id: 'e1', sourceNodeId: 'n1', targetNodeId: 'n2', routing: 'orthogonal' }],
    };
    const roundTripped = parseFlowConfig(serializeFlowConfig(jsonSafe));
    expect(roundTripped.nodes[0]?.data).toEqual(jsonSafe.nodes[0]?.data);
  });

  it('rejects Map/Set, non-finite numbers, circular references, and conflicting diagram payloads with paths (FL14.5)', () => {
    const withMap = {
      schemaVersion: FLOW_SCHEMA_VERSION,
      nodes: [{ id: 'a', label: 'A', x: 0, y: 0, data: { lookup: new Map([['k', 1]]), badNum: Number.NaN } }],
      edges: [],
    } as unknown as FlowGraphConfig;
    try {
      serializeFlowConfig(withMap);
      throw new Error('Expected FlowConfigError for Map and NaN');
    } catch (err) {
      expect(err).toBeInstanceOf(FlowConfigError);
      const paths = new Set((err as FlowConfigError).issues.map((i) => i.path));
      expect(paths.has('nodes[0].data.lookup')).toBe(true);
      expect(paths.has('nodes[0].data.badNum')).toBe(true);
    }

    const circularData: Record<string, unknown> = { name: 'loop' };
    circularData.self = circularData;
    try {
      serializeFlowConfig({
        schemaVersion: FLOW_SCHEMA_VERSION,
        nodes: [{ id: 'a', label: 'A', x: 0, y: 0, data: circularData }],
        edges: [],
      });
      throw new Error('Expected FlowConfigError for circular metadata');
    } catch (err) {
      expect(err).toBeInstanceOf(FlowConfigError);
      expect((err as FlowConfigError).issues[0]?.code).toBe('CIRCULAR_REFERENCE');
      expect((err as FlowConfigError).issues[0]?.path).toBe('nodes[0].data.self');
    }

    // Conflicting specialized diagram + timeline
    expect(() =>
      parseFlowConfig({
        schemaVersion: 1,
        nodes: [],
        edges: [],
        sequence: { participants: [{ id: 'a', label: 'A' }], messages: [] },
        timeline: {
          sections: [{ id: 's1', title: 'S1', periods: [{ id: 'p1', label: 'Q1', events: ['Start'] }] }],
        },
      })
    ).toThrow(/CONFLICTING|Conflicting/i);
  });

  it('rejects unsupported versions, invalid graphs, and prototype pollution keys', () => {
    expect(() => parseFlowConfig('bad json')).toThrow(FlowConfigError);
    expect(() => parseFlowConfig({ schemaVersion: 2, nodes: [], edges: [] })).toThrow(FlowConfigError);
    expect(() => parseFlowConfig({ schemaVersion: 1, nodes: 'bad', edges: [] })).toThrow(FlowConfigError);
    expect(() =>
      parseFlowConfig('{"schemaVersion":1,"nodes":[],"edges":[],"__proto__":{"admin":true}}')
    ).toThrow(FlowConfigError);
    expect(() =>
      parseFlowConfig({
        schemaVersion: 1,
        nodes: [{ id: 'n1', label: 'A', x: 0, y: 0 }],
        edges: [{ id: 'e1', sourceNodeId: 'n1', targetNodeId: 'missing' }],
      })
    ).toThrow(FlowConfigError);
  });

  it('rejects null node entries and non-string labels in JSON while preserving valid SVG export (issue #16)', () => {
    try {
      parseFlowConfig('{"schemaVersion":1,"nodes":[null],"edges":[]}');
      throw new Error('Expected FlowConfigError for null node');
    } catch (err) {
      expect(err).toBeInstanceOf(FlowConfigError);
      expect((err as FlowConfigError).issues[0]?.path).toBe('nodes[0]');
    }

    try {
      parseFlowConfig('{"schemaVersion":1,"nodes":[{"id":"a","label":123,"x":0,"y":0}],"edges":[]}');
      throw new Error('Expected FlowConfigError for numeric label');
    } catch (err) {
      expect(err).toBeInstanceOf(FlowConfigError);
      expect((err as FlowConfigError).issues.some((i) => i.path === 'nodes[0].label')).toBe(true);
    }

    const valid = parseFlowConfig(
      JSON.stringify({
        schemaVersion: 1,
        direction: 'LR',
        nodes: [
          { id: 'a', label: 'Ingest', x: 20, y: 40 },
          { id: 'b', label: 'Store', x: 260, y: 40 },
        ],
        edges: [{ id: 'e1', sourceNodeId: 'a', targetNodeId: 'b', label: 'rows' }],
      })
    );
    const svg = buildFlowSvgMarkup(valid);
    expect(svg).toContain('<svg');
    expect(svg).toContain('Ingest');
    expect(svg).toContain('Store');
  });

  it('rejects malformed sequence participant labels during JSON import (F12)', () => {
    try {
      parseFlowConfig(
        JSON.stringify({
          schemaVersion: 1,
          nodes: [],
          edges: [],
          sequence: {
            participants: [{ id: 'a' }],
            messages: [],
          },
        })
      );
      throw new Error('Expected FlowConfigError for missing sequence participant label');
    } catch (err) {
      expect(err).toBeInstanceOf(FlowConfigError);
      expect((err as FlowConfigError).issues.some((i) => i.path === 'sequence.participants[0].label')).toBe(true);
    }
  });

  it('rejects invalid direction, routing, port side, and negative group width on import and save (F23)', () => {
    const invalidCfg = {
      schemaVersion: 1,
      direction: 'NORTH',
      groups: [{ id: 'g1', label: 'Group', width: -50 }],
      nodes: [
        { id: 'a', label: 'A', x: 0, y: 0, ports: [{ id: 'p1', direction: 'out', side: 'middle' }] },
        { id: 'b', label: 'B', x: 200, y: 0 },
      ],
      edges: [{ id: 'e1', sourceNodeId: 'a', targetNodeId: 'b', routing: 'arc' }],
    };
    try {
      parseFlowConfig(JSON.stringify(invalidCfg));
      throw new Error('Expected FlowConfigError for invalid geometry and enums');
    } catch (err) {
      expect(err).toBeInstanceOf(FlowConfigError);
      const paths = new Set((err as FlowConfigError).issues.map((i) => i.path));
      expect(paths.has('direction')).toBe(true);
      expect(paths.has('groups[0].width')).toBe(true);
      expect(paths.has('nodes[0].ports[0].side')).toBe(true);
      expect(paths.has('edges[0].routing')).toBe(true);
    }

    expect(() => serializeFlowConfig(invalidCfg as unknown as FlowGraphConfig)).toThrow(FlowConfigError);
  });

  it('preserves diagramKind, metadata, and viewport and previews JSON imports safely (FL15.1)', () => {
    const doc: FlowGraphConfig = {
      schemaVersion: FLOW_SCHEMA_VERSION,
      id: 'doc-42',
      title: 'Orders Schema',
      direction: 'TB',
      diagramKind: 'er',
      metadata: { owner: 'data-eng', revisionTag: 'v3' },
      viewport: { x: -40, y: 18, zoom: 1.25 },
      nodes: [
        { id: 'orders', label: 'Orders', shape: 'entity', x: 112, y: 64, fields: [{ name: 'id', type: 'uuid', key: 'PK' }] },
      ],
      edges: [],
    };
    const json = serializeFlowConfig(doc);
    const previewOk = previewFlowJsonImport(json);
    expect(previewOk.ok).toBe(true);
    if (previewOk.ok) {
      expect(previewOk.config.id).toBe('doc-42');
      expect(previewOk.config.title).toBe('Orders Schema');
      expect(previewOk.config.direction).toBe('TB');
      expect(previewOk.config.diagramKind).toBe('er');
      expect(previewOk.config.metadata).toEqual({ owner: 'data-eng', revisionTag: 'v3' });
      expect(previewOk.config.viewport).toEqual({ x: -40, y: 18, zoom: 1.25 });
    }

    const previewBadJson = previewFlowJsonImport('{not valid');
    expect(previewBadJson.ok).toBe(false);
    if (!previewBadJson.ok) {
      expect(previewBadJson.issues[0]?.code).toBe('INVALID_JSON');
    }

    const previewBadViewport = previewFlowJsonImport(
      JSON.stringify({ ...doc, viewport: { x: 0, y: 0, zoom: -1 } })
    );
    expect(previewBadViewport.ok).toBe(false);
    if (!previewBadViewport.ok) {
      expect(previewBadViewport.issues.some((i) => i.code === 'INVALID_VIEWPORT')).toBe(true);
    }
  });

  it('is safe to import in a Node SSR environment without DOM globals', async () => {
    const mod = await import('../src/index.js');
    expect(typeof mod.autoLayoutFlowGraph).toBe('function');
    expect(typeof mod.routeAllFlowEdges).toBe('function');
    expect(typeof mod.validateFlowGraph).toBe('function');
    expect(typeof mod.canConnectPorts).toBe('function');
  });
});
