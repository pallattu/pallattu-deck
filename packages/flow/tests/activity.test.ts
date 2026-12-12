import { describe, expect, it } from 'vitest';
import { buildFlowSvgMarkup } from '../src/index.js';
import { FlowDslError, parseFlowDsl, serializeFlowDsl } from '../src/dsl.js';
import { renderFlowBlockToSvg } from '../src/markdown.js';

const ORDER_ACTIVITY_DSL = `activity TB
title "Order Fulfillment Activity"
partition(customer, "Customer") {
  initial(start, "Order Started")
  action(place, "Submit Order", "Web checkout")
  accept_event(ack, "Receive Receipt")
}
partition(fulfillment, "Fulfillment") {
  fork(f1, "Split Fulfillment")
  action(pack, "Pack Items")
  send_signal(notify, "Send Shipment Notice")
  object_node(label_obj, "Shipping Label", "[Printed]")
  join(j1, "Sync Tasks")
  decision(ok, "Quality Passed?")
  action(ship, "Dispatch Carrier")
  flow_final(abort_branch, "Cancel Flow")
  final(done, "Order Complete")
}
start --> place
place --> f1
f1 --> pack
f1 --> notify
pack -.->|emits| label_obj
label_obj -.-> j1
notify --> j1
j1 --> ok
ok -->|Yes| ship
ok -->|No| abort_branch
ship --> ack
ack --> done`;

describe('UML Activity Diagrams (FL11a)', () => {
  it('parses all UML activity control, signal, object nodes, partitions, and flows cleanly', () => {
    const parsed = parseFlowDsl(ORDER_ACTIVITY_DSL);
    expect(parsed.kind).toBe('activity');
    expect(parsed.config.title).toBe('Order Fulfillment Activity');
    expect(parsed.config.direction).toBe('TB');
    expect(parsed.config.layoutMode).toBe('swimlane');
    expect(parsed.config.groups).toHaveLength(2);
    expect(parsed.config.nodes).toHaveLength(12);
    expect(parsed.config.edges).toHaveLength(12);

    const byId = new Map(parsed.config.nodes.map((n) => [n.id, n]));
    expect(byId.get('start')?.shape).toBe('circle');
    expect(byId.get('start')?.type).toBe('activity_initial');
    expect(byId.get('f1')?.shape).toBe('syncBar');
    expect(byId.get('f1')?.width).toBe(160);
    expect(byId.get('f1')?.height).toBe(14);
    expect(byId.get('notify')?.shape).toBe('sendSignal');
    expect(byId.get('ack')?.shape).toBe('acceptEvent');
    expect(byId.get('label_obj')?.shape).toBe('rect');
    expect(byId.get('label_obj')?.subtitle).toBe('[Printed]');
    expect(byId.get('abort_branch')?.type).toBe('activity_flow_final');
    expect(byId.get('done')?.type).toBe('activity_final');

    const objectFlowEdge = parsed.config.edges.find((e) => e.sourceNodeId === 'pack');
    expect(objectFlowEdge?.lineStyle).toBe('dashed');
    expect(objectFlowEdge?.markerEnd).toBe('openArrow');
    expect(objectFlowEdge?.label).toBe('emits');
  });

  it('round-trips via serializeFlowDsl and preserves control semantics', () => {
    const parsed = parseFlowDsl(ORDER_ACTIVITY_DSL);
    const serialized = serializeFlowDsl(parsed.config);
    expect(serialized).toContain('activity TB');
    expect(serialized).toContain('partition(fulfillment, "Fulfillment")');
    expect(serialized).toContain('send_signal(notify,');
    expect(serialized).toContain('accept_event(ack,');
    expect(serialized).toContain('object_flow(pack, label_obj, "emits")');

    const reparsed = parseFlowDsl(serialized);
    expect(reparsed.kind).toBe('activity');
    expect(reparsed.config.nodes).toHaveLength(parsed.config.nodes.length);
    expect(reparsed.config.edges).toHaveLength(parsed.config.edges.length);
    expect(reparsed.config.groups).toHaveLength(2);
  });

  it('supports LR horizontal syncBar sizing and reports actionable DSL errors', () => {
    const lrParsed = parseFlowDsl(`activityDiagram LR
initial(s)
fork(fk)
action(a, "Run")
join(jn)
final(e)
flow(s, fk)
flow(fk, a)
flow(a, jn)
flow(jn, e)`);

    expect(lrParsed.config.direction).toBe('LR');
    const forkNode = lrParsed.config.nodes.find((n) => n.id === 'fk');
    expect(forkNode?.width).toBe(16);
    expect(forkNode?.height).toBe(120);

    expect(() =>
      parseFlowDsl(`activity TB
initial(s)
s --> missing_target`)
    ).toThrowError(FlowDslError);

    expect(() =>
      parseFlowDsl(`activity TB
partition(p1, "Open") {
  action(a, "Inside")`)
    ).toThrowError(/Unclosed activity partition/i);
  });

  it('exports light/dark SVG and Markdown SVG with authentic UML activity primitives', () => {
    const parsed = parseFlowDsl(ORDER_ACTIVITY_DSL);
    const lightSvg = buildFlowSvgMarkup(parsed.config, { theme: 'light' });
    const darkSvg = buildFlowSvgMarkup(parsed.config, { theme: 'dark' });

    expect(lightSvg).toContain('data-uml-activity="activity_initial"');
    expect(lightSvg).toContain('data-uml-activity="activity_final"');
    expect(lightSvg).toContain('data-uml-activity="activity_flow_final"');
    expect(lightSvg).toContain('data-shape="sendSignal"');
    expect(lightSvg).toContain('data-shape="acceptEvent"');
    expect(lightSvg).toContain('data-shape="syncBar"');
    expect(lightSvg).toContain('<polygon');
    expect(lightSvg).toContain('<line');
    expect(lightSvg).toContain('Send Shipment Notice');
    expect(lightSvg).toContain('Receive Receipt');

    expect(darkSvg).toContain('#0f172a');
    expect(darkSvg).toContain('#f8fafc');

    const mdSvg = renderFlowBlockToSvg(ORDER_ACTIVITY_DSL, { theme: 'light' });
    expect(mdSvg).toContain('data-uml-activity="activity_final"');
  });
});
