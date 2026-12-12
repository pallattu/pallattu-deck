import { describe, expect, it } from 'vitest';
import { buildFlowSvgMarkup } from '../src/index.js';
import { FlowDslError, parseFlowDsl, serializeFlowDsl } from '../src/dsl.js';
import { renderFlowBlockToSvg } from '../src/markdown.js';

const CHECKOUT_COMPONENT_DSL = `component LR
title "Checkout Subsystem Architecture"
subsystem(edge_sub, "Storefront Edge") {
  component(api_gw, "API Gateway", "Edge router") {
    port(p_in, "HTTPS", in, left)
    port(p_auth, "Auth", out, right)
    port(p_pay, "Payments", out, right)
  }
  interface(auth_if, "ITokenVerifier")
}
component(auth_svc, "Auth Service", "OAuth2 / OIDC") {
  port(p_verify, "Verify", out, left)
}
component(pay_svc, "Billing Engine", "Settlement") {
  port(p_charge, "Charge", in, left)
  port(p_db, "Ledger", out, right)
}
artifact(billing_jar, "billing-worker.wasm", "Build 4.2")
database(ledger_db, "Ledger Store", "PostgreSQL 16")
provides(api_gw.p_auth, auth_if, "JWT claims")
requires(auth_svc.p_verify, auth_if)
assembly(api_gw.p_pay, pay_svc.p_charge, "IPaymentPort")
delegates(pay_svc, billing_jar)
depends(pay_svc.p_db, ledger_db)`;

describe('UML Component Diagrams (FL11b)', () => {
  it('parses components, border ports, interfaces, artifacts, subsystems, and connectors', () => {
    const parsed = parseFlowDsl(CHECKOUT_COMPONENT_DSL);
    expect(parsed.kind).toBe('component');
    expect(parsed.config.title).toBe('Checkout Subsystem Architecture');
    expect(parsed.config.direction).toBe('LR');
    expect(parsed.config.groups).toHaveLength(1);
    expect(parsed.config.nodes).toHaveLength(6);
    expect(parsed.config.edges).toHaveLength(5);

    const byId = new Map(parsed.config.nodes.map((n) => [n.id, n]));
    expect(byId.get('api_gw')?.type).toBe('uml_component');
    expect(byId.get('api_gw')?.stereotype).toBe('component');
    expect(byId.get('api_gw')?.icon).toBe('component');
    expect(byId.get('api_gw')?.ports).toHaveLength(3);
    expect(byId.get('auth_if')?.type).toBe('uml_interface');
    expect(byId.get('billing_jar')?.type).toBe('uml_artifact');
    expect(byId.get('ledger_db')?.type).toBe('uml_database');

    const providesEdge = parsed.config.edges.find((e) => e.markerEnd === 'lollipop');
    expect(providesEdge?.sourceNodeId).toBe('api_gw');
    expect(providesEdge?.sourcePortId).toBe('p_auth');

    const requiresEdge = parsed.config.edges.find((e) => e.markerStart === 'none' && e.markerEnd === 'socket');
    expect(requiresEdge?.sourceNodeId).toBe('auth_svc');
    expect(requiresEdge?.sourcePortId).toBe('p_verify');

    const assemblyEdge = parsed.config.edges.find(
      (e) => e.markerStart === 'lollipop' && e.markerEnd === 'socket'
    );
    expect(assemblyEdge?.label).toBe('IPaymentPort');

    const dependsEdge = parsed.config.edges.find((e) => e.lineStyle === 'dashed');
    expect(dependsEdge?.label).toBe('<<use>>');
  });

  it('round-trips via serializeFlowDsl preserving ports and connector semantics', () => {
    const parsed = parseFlowDsl(CHECKOUT_COMPONENT_DSL);
    const serialized = serializeFlowDsl(parsed.config);
    expect(serialized).toContain('component LR');
    expect(serialized).toContain('subsystem(edge_sub, "Storefront Edge")');
    expect(serialized).toContain('port(p_auth, "Auth", out, right)');
    expect(serialized).toContain('provides(api_gw.p_auth, auth_if, "JWT claims")');
    expect(serialized).toContain('assembly(api_gw.p_pay, pay_svc.p_charge, "IPaymentPort")');

    const reparsed = parseFlowDsl(serialized);
    expect(reparsed.kind).toBe('component');
    expect(reparsed.config.nodes).toHaveLength(parsed.config.nodes.length);
    expect(reparsed.config.edges).toHaveLength(parsed.config.edges.length);
    expect(reparsed.config.nodes.find((n) => n.id === 'api_gw')?.ports).toHaveLength(3);
  });

  it('validates port scope and unknown port endpoints with actionable errors', () => {
    expect(() =>
      parseFlowDsl(`component LR
port(orphan, "Orphan", out)`)
    ).toThrowError(FlowDslError);

    expect(() =>
      parseFlowDsl(`componentDiagram LR
component(a, "A")
component(b, "B")
assembly(a.missing, b)`)
    ).toThrowError(/unknown source port "a.missing"/i);
  });

  it('exports light/dark SVG and Markdown SVG with lollipop/socket markers and square border ports', () => {
    const parsed = parseFlowDsl(CHECKOUT_COMPONENT_DSL);
    const lightSvg = buildFlowSvgMarkup(parsed.config, { theme: 'light' });
    const darkSvg = buildFlowSvgMarkup(parsed.config, { theme: 'dark' });

    expect(lightSvg).toContain('id="pf-marker-lollipop"');
    expect(lightSvg).toContain('id="pf-marker-socket"');
    expect(lightSvg).toContain('marker-end="url(#pf-marker-lollipop)"');
    expect(lightSvg).toContain('marker-end="url(#pf-marker-socket)"');
    expect(lightSvg).toContain('data-uml-component="uml_component"');
    expect(lightSvg).toContain('&lt;&lt;component&gt;&gt;');
    expect(lightSvg).toContain('<rect x=');
    expect(lightSvg).toContain('data-port-id="p_auth"');

    expect(darkSvg).toContain('#0f172a');
    expect(darkSvg).toContain('#f8fafc');

    const mdSvg = renderFlowBlockToSvg(CHECKOUT_COMPONENT_DSL, { theme: 'light' });
    expect(mdSvg).toContain('pf-marker-lollipop');
  });
});
