import { describe, expect, it } from 'vitest';
import {
  buildFlowSvgMarkup,
  parseFlowConfig,
  serializeFlowConfig,
  validateFlowGraph,
} from '../src/index.js';
import { parseFlowDsl, serializeFlowDsl } from '../src/dsl.js';

const COMPOSITE_DSL = `composite LR
title OrderProcessor Internal Structure
classifier(proc, "OrderProcessor") {
  port(http_in, "api : HttpPort")
  part(val, "validator : OrderValidator") {
    port(p_in, "ValidateIn", in, left)
    port(p_out, "ValidOrder", out, right)
  }
  part(pricer, "pricing : PricingEngine") {
    port(p_req, "QuoteReq", in, left)
  }
  collaboration(rule, "PromoDiscount")
}
delegate(http_in, val.p_in, "POST /orders")
assembly(val.p_out, pricer.p_req, "IPricing")
connect(pricer, rule, "applies")`;

const PROFILE_DSL = `profile TB
title Persistence & Audit Profile
profile(orm_prof, "persistenceProfile") {
  metaclass(mc_class, "Class")
  metaclass(mc_prop, "Property")
  stereotype(st_entity, "Entity") {
    + tableName: String
    + audited: Boolean
  }
  stereotype(st_column, "Column") {
    + name: String
    + nullable: Boolean
  }
  enumeration(enum_cascade, "CascadeType") {
    + ALL
    + PERSIST
  }
}
st_entity --|> mc_class : <<extend>>
st_column --|> mc_prop : <<extend>>
st_entity -.-> enum_cascade : <<use>>`;

describe('UML Composite Structure & Profile diagrams', () => {
  it('parses Composite Structure diagrams with structured classifiers, boundary ports, and assembly connectors', () => {
    const parsed = parseFlowDsl(COMPOSITE_DSL);
    expect(parsed.kind).toBe('composite');
    expect(parsed.config.groups?.[0]?.variant).toBe('composite');
    expect(parsed.config.nodes).toHaveLength(4);
    expect(parsed.config.edges[1]?.markerStart).toBe('socket');
    expect(parsed.config.edges[1]?.markerEnd).toBe('lollipop');

    const lightSvg = buildFlowSvgMarkup(parsed.config, { theme: 'light', direction: 'LR' });
    const darkSvg = buildFlowSvgMarkup(parsed.config, { theme: 'dark', direction: 'LR' });
    expect(lightSvg).toContain('data-variant="composite"');
    expect(lightSvg).toContain('data-uml-composite="uml_composite_part"');
    expect(lightSvg).toContain('data-port-id="p_out"');
    expect(lightSvg).toContain('pf-marker-lollipop');
    expect(darkSvg).toContain('#0f172a');

    const roundTrip = serializeFlowDsl(parsed.config);
    expect(roundTrip).toContain('composite LR');
    const reparsed = parseFlowDsl(roundTrip);
    expect(reparsed.kind).toBe('composite');
    expect(reparsed.config.groups?.[0]?.variant).toBe('composite');
    expect(reparsed.config.edges.map((e) => e.markerEnd)).toEqual(['openArrow', 'lollipop', 'none']);

    const json = serializeFlowConfig(reparsed.config);
    expect(validateFlowGraph(parseFlowConfig(json)).valid).toBe(true);
  });

  it('parses Profile diagrams with <<metaclass>>, <<stereotype>> tagged values, and filledTriangle extension arrows', () => {
    const parsed = parseFlowDsl(PROFILE_DSL);
    expect(parsed.kind).toBe('profile');
    expect(parsed.config.groups?.[0]?.variant).toBe('package');
    expect(parsed.config.nodes).toHaveLength(5);
    const entityNode = parsed.config.nodes.find((n) => n.id === 'st_entity');
    expect(entityNode?.stereotype).toBe('stereotype');
    expect(entityNode?.attributes?.map((a) => a.name)).toEqual(['tableName', 'audited']);
    expect(parsed.config.edges[0]?.markerEnd).toBe('filledTriangle');

    const lightSvg = buildFlowSvgMarkup(parsed.config, { theme: 'light', direction: 'TB' });
    const darkSvg = buildFlowSvgMarkup(parsed.config, { theme: 'dark', direction: 'TB' });
    expect(lightSvg).toContain('pf-marker-filledTriangle');
    expect(lightSvg).toContain('&lt;&lt;metaclass&gt;&gt;');
    expect(lightSvg).toContain('&lt;&lt;stereotype&gt;&gt;');
    expect(lightSvg).toContain('data-uml-profile="uml_profile_metaclass"');
    expect(darkSvg).toContain('#0f172a');

    const roundTrip = serializeFlowDsl(parsed.config);
    expect(roundTrip).toContain('profile TB');
    const reparsed = parseFlowDsl(roundTrip);
    expect(reparsed.kind).toBe('profile');
    expect(reparsed.config.edges[0]?.markerEnd).toBe('filledTriangle');

    const json = serializeFlowConfig(reparsed.config);
    expect(validateFlowGraph(parseFlowConfig(json)).valid).toBe(true);
  });

  it('rejects unclosed composite or profile blocks and invalid group variants', () => {
    expect(() =>
      parseFlowDsl(`composite LR
classifier(c1, "Bad") {
  part(p1, "P1")`)
    ).toThrow(/Unclosed composite/i);

    expect(() =>
      parseFlowDsl(`profile TB
stereotype(s1, "Bad") {
  + tag: String`)
    ).toThrow(/Unclosed stereotype/i);

    const invalid = validateFlowGraph({
      schemaVersion: 1,
      groups: [{ id: 'g1', label: 'Bad', variant: 'other' as unknown as 'composite' }],
      nodes: [{ id: 'n1', label: 'Node', groupId: 'g1', x: 0, y: 0 }],
      edges: [],
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.issues.some((i) => i.code === 'INVALID_GROUP')).toBe(true);
  });

  it('preserves solid arrow styles and custom in/out ports across composite DSL round-trips', () => {
    const solidArrowSource = `composite LR
part(a, "App")
part(b, "Backend")
a -> b : sends request`;

    const parsedSolid = parseFlowDsl(solidArrowSource);
    expect(parsedSolid.config.edges[0]).toMatchObject({
      sourceNodeId: 'a',
      targetNodeId: 'b',
      lineStyle: 'solid',
      markerStart: 'none',
      markerEnd: 'openArrow',
      label: 'sends request',
    });

    const serializedSolid = serializeFlowDsl(parsedSolid.config);
    expect(serializedSolid).toContain('a -> b : sends request');
    expect(serializedSolid).not.toContain('delegate(');

    const reparsedSolid = parseFlowDsl(serializedSolid);
    expect(reparsedSolid.config.edges[0]).toMatchObject({
      sourceNodeId: 'a',
      targetNodeId: 'b',
      lineStyle: 'solid',
      markerStart: 'none',
      markerEnd: 'openArrow',
      label: 'sends request',
    });

    const customPortsSource = `composite LR
part(a, "App") {
  port(out, "Events", out, top)
}
part(c, "Gateway") {
  port(in, "Ingress", in, bottom)
  port(out, "Forward", out, right)
}
part(b, "Backend")
assembly(a.out, b.in, "Events")
delegate(c.out, b.in, "forward")
connect(a, c, "sync")`;

    const parsedPorts = parseFlowDsl(customPortsSource);
    const serializedPorts = serializeFlowDsl(parsedPorts.config);
    expect(serializedPorts).toContain('part(b, "Backend")\n');
    expect(serializedPorts).not.toContain('part(b, "Backend") {');

    const reparsedPorts = parseFlowDsl(serializedPorts);
    const partA = reparsedPorts.config.nodes.find((n) => n.id === 'a');
    const partC = reparsedPorts.config.nodes.find((n) => n.id === 'c');
    const partB = reparsedPorts.config.nodes.find((n) => n.id === 'b');

    expect(partA?.ports).toEqual([
      { id: 'out', label: 'Events', direction: 'out', side: 'top' },
    ]);
    expect(partC?.ports).toEqual([
      { id: 'in', label: 'Ingress', direction: 'in', side: 'bottom' },
      { id: 'out', label: 'Forward', direction: 'out', side: 'right' },
    ]);
    expect(partB?.ports).toEqual([
      { id: 'in', direction: 'in', side: 'left' },
      { id: 'out', direction: 'out', side: 'right' },
    ]);

    expect(reparsedPorts.config.edges.map((e) => ({
      sourceNodeId: e.sourceNodeId,
      sourcePortId: e.sourcePortId,
      targetNodeId: e.targetNodeId,
      targetPortId: e.targetPortId,
      lineStyle: e.lineStyle,
      markerStart: e.markerStart,
      markerEnd: e.markerEnd,
      label: e.label,
    }))).toEqual([
      {
        sourceNodeId: 'a',
        sourcePortId: 'out',
        targetNodeId: 'b',
        targetPortId: 'in',
        lineStyle: 'solid',
        markerStart: 'socket',
        markerEnd: 'lollipop',
        label: 'Events',
      },
      {
        sourceNodeId: 'c',
        sourcePortId: 'out',
        targetNodeId: 'b',
        targetPortId: 'in',
        lineStyle: 'dashed',
        markerStart: 'none',
        markerEnd: 'openArrow',
        label: 'forward',
      },
      {
        sourceNodeId: 'a',
        sourcePortId: undefined,
        targetNodeId: 'c',
        targetPortId: undefined,
        lineStyle: 'solid',
        markerStart: 'none',
        markerEnd: 'none',
        label: 'sync',
      },
    ]);
  });
});
