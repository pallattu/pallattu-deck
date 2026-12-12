import { describe, expect, it } from 'vitest';
import {
  buildFlowSvgMarkup,
  parseFlowConfig,
  resolveInteractionFrameLayout,
  resolveNodeSize,
  serializeFlowConfig,
  validateFlowGraph,
} from '../src/index.js';
import { parseFlowDsl, serializeFlowDsl } from '../src/dsl.js';

const COMM_DSL = `communication LR
title Checkout Collaboration
actor(cust, "customer : Actor")
object(ctrl, "checkout : Controller")
object(inv, "inventory : InventorySvc")
object(pay, "billing : PaymentGateway")
cust -> ctrl : 1: submitOrder(cartId)
ctrl -> inv : 1.1: reserveStock(items)
inv -.-> ctrl : 1.2: reservationId
ctrl -> pay : 1.3: authorize(total)
pay -.-> ctrl : 1.4: authReceipt
ctrl -.-> cust : 2: confirmation`;

const INTERACTION_DSL = `interaction TB
title Order Checkout Overview
initial(start, "Start")
sd(login_ref, "Authenticate Session", "Client -> Gateway: POST /session; Gateway -> Auth: verifyToken")
decision(auth_ok, "Authorized?")
sd pay_flow "Capture Payment" {
  Checkout -> PaymentSvc: charge(orderId)
  PaymentSvc --> Checkout: receiptId
}
ref(audit_ref, "Log Audit Trail", "AuditSvc -> Ledger: appendEvent")
final(done, "Done")
start -> login_ref
login_ref -> auth_ok
auth_ok -> pay_flow : [valid]
auth_ok -> done : [denied]
pay_flow -> audit_ref
audit_ref -> done`;

describe('UML Communication & Interaction Overview diagrams', () => {
  it('parses Communication diagrams with numbered sequence links and exports SVG in light/dark themes', () => {
    const parsed = parseFlowDsl(COMM_DSL);
    expect(parsed.kind).toBe('communication');
    expect(parsed.config.nodes).toHaveLength(4);
    expect(parsed.config.edges).toHaveLength(6);
    expect(parsed.config.edges[0]?.label).toBe('1: submitOrder(cartId)');
    expect(parsed.config.edges[2]?.lineStyle).toBe('dashed');

    const lightSvg = buildFlowSvgMarkup(parsed.config, { theme: 'light', direction: 'LR' });
    const darkSvg = buildFlowSvgMarkup(parsed.config, { theme: 'dark', direction: 'LR' });
    expect(lightSvg).toContain('1: submitOrder(cartId)');
    expect(lightSvg).toContain('data-uml-object="true"');
    expect(darkSvg).toContain('#0f172a');

    const roundTrip = serializeFlowDsl(parsed.config);
    expect(roundTrip).toContain('communication LR');
    const reparsed = parseFlowDsl(roundTrip);
    expect(reparsed.kind).toBe('communication');
    expect(reparsed.config.edges.map((e) => e.label)).toEqual(parsed.config.edges.map((e) => e.label));

    const json = serializeFlowConfig(reparsed.config);
    expect(validateFlowGraph(parseFlowConfig(json)).valid).toBe(true);
  });

  it('parses Interaction Overview diagrams with inline sd/ref frames and activity control nodes', () => {
    const parsed = parseFlowDsl(INTERACTION_DSL);
    expect(parsed.kind).toBe('interaction');
    const sdNode = parsed.config.nodes.find((n) => n.id === 'pay_flow');
    expect(sdNode?.shape).toBe('interactionFrame');
    expect(sdNode?.stereotype).toBe('sd');
    expect(sdNode?.interactionLines).toEqual([
      'Checkout -> PaymentSvc: charge(orderId)',
      'PaymentSvc --> Checkout: receiptId',
    ]);

    const refNode = parsed.config.nodes.find((n) => n.id === 'audit_ref');
    expect(refNode?.shape).toBe('interactionFrame');
    expect(refNode?.stereotype).toBe('ref');

    const layoutMetrics = resolveInteractionFrameLayout(sdNode!);
    expect(layoutMetrics.linesHeight).toBeGreaterThan(40);
    const size = resolveNodeSize(sdNode!);
    expect(size.height).toBeGreaterThanOrEqual(layoutMetrics.headerHeight + layoutMetrics.linesHeight);

    const lightSvg = buildFlowSvgMarkup(parsed.config, { theme: 'light', direction: 'TB' });
    const darkSvg = buildFlowSvgMarkup(parsed.config, { theme: 'dark', direction: 'TB' });
    expect(lightSvg).toContain('data-shape="interactionFrame"');
    expect(lightSvg).toContain('Checkout -&gt; PaymentSvc: charge(orderId)');
    expect(lightSvg).toContain('data-uml-activity="activity_initial"');
    expect(darkSvg).toContain('#0f172a');

    const roundTrip = serializeFlowDsl(parsed.config);
    expect(roundTrip).toContain('interaction TB');
    const reparsed = parseFlowDsl(roundTrip);
    expect(reparsed.kind).toBe('interaction');
    expect(reparsed.config.nodes.find((n) => n.id === 'pay_flow')?.interactionLines).toEqual(
      sdNode?.interactionLines
    );

    const json = serializeFlowConfig(reparsed.config);
    expect(validateFlowGraph(parseFlowConfig(json)).valid).toBe(true);
  });

  it('validates interactionLines entries and rejects unclosed blocks', () => {
    expect(() =>
      parseFlowDsl(`interaction TB
sd bad_frame "Incomplete" {
  A -> B: ping`)
    ).toThrow(/Unclosed interaction frame/i);

    const invalid = validateFlowGraph({
      schemaVersion: 1,
      nodes: [
        {
          id: 'f1',
          label: 'Frame',
          shape: 'interactionFrame',
          interactionLines: [''],
          x: 0,
          y: 0,
        },
      ],
      edges: [],
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.issues.some((i) => i.code === 'INVALID_FIELD')).toBe(true);
  });
});
