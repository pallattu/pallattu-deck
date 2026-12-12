import { describe, expect, it } from 'vitest';
import {
  buildFlowSvgMarkup,
  buildTimingSvgMarkup,
  layoutTimingDiagram,
  parseFlowConfig,
  serializeFlowConfig,
  validateFlowGraph,
} from '../src/index.js';
import { parseFlowDsl, serializeFlowDsl } from '../src/dsl.js';

const TCP_TIMING_DSL = `timing
title TCP Three-Way Handshake Timing
unit ms
range 0..60
lifeline client "Client" states [Closed, SynSent, Established]
lifeline server "Server" states [Listen, SynRcvd, Established]
at 0 client is Closed
at 10 client is SynSent : Send SYN
at 25 client is Established : Send ACK
at 0 server is Listen
at 15 server is SynRcvd : Recv SYN
at 35 server is Established : Recv ACK
constraint client 10..25 : Handshake RTT (15 ms)
client@10 -> server@15 : SYN
server@15 -> client@25 : SYN-ACK
client@25 -> server@35 : ACK`;

describe('timing diagrams', () => {
  it('parses timing DSL, computes stepped waveforms/ticks, and exports SVG in light/dark themes', () => {
    const parsed = parseFlowDsl(TCP_TIMING_DSL);
    expect(parsed.kind).toBe('timing');
    expect(parsed.config.timing?.lifelines).toHaveLength(2);
    expect(parsed.config.timing?.constraints).toHaveLength(1);
    expect(parsed.config.timing?.messages).toHaveLength(3);

    const layout = layoutTimingDiagram(parsed.config.timing!);
    expect(layout.title).toBe('TCP Three-Way Handshake Timing');
    expect(layout.unit).toBe('ms');
    expect(layout.minTime).toBe(0);
    expect(layout.maxTime).toBe(60);
    expect(layout.lifelines).toHaveLength(2);
    expect(layout.lifelines[0]?.waveformPath).toMatch(/^M /);
    expect(layout.lifelines[0]?.points.length).toBeGreaterThanOrEqual(4);
    expect(layout.constraints).toHaveLength(1);
    expect(layout.messages).toHaveLength(3);

    const lightSvg = buildTimingSvgMarkup(parsed.config.timing!, { theme: 'light' });
    const darkSvg = buildFlowSvgMarkup(parsed.config, { theme: 'dark' });
    expect(lightSvg).toContain('data-timing-lifeline="client"');
    expect(lightSvg).toContain('data-timing-constraint="tc_1"');
    expect(lightSvg).toContain('data-timing-message="tm_1"');
    expect(lightSvg).toContain('Handshake RTT (15 ms)');
    expect(darkSvg).toContain('#0f172a');
    expect(darkSvg).toContain('data-timing-waveform="server"');
  });

  it('round-trips timing diagrams through DSL serialization and JSON config validation', () => {
    const first = parseFlowDsl(TCP_TIMING_DSL);
    const dslText = serializeFlowDsl(first.config);
    expect(dslText).toContain('timing');
    expect(dslText).toContain('lifeline client "Client" states [Closed, SynSent, Established]');

    const second = parseFlowDsl(dslText);
    expect(second.kind).toBe('timing');
    expect(second.config.timing?.lifelines.map((l) => l.id)).toEqual(['client', 'server']);
    expect(second.config.timing?.messages).toEqual(first.config.timing?.messages);

    const json = serializeFlowConfig(second.config);
    const reparsedJson = parseFlowConfig(json);
    expect(reparsedJson.timing?.title).toBe('TCP Three-Way Handshake Timing');
    expect(validateFlowGraph(reparsedJson).valid).toBe(true);
  });

  it('rejects unknown lifelines, invalid states, and bad timing ranges', () => {
    expect(() =>
      parseFlowDsl(`timing
lifeline cpu "CPU" states [Idle, Busy]
at 5 gpu is Busy`)
    ).toThrow(/unknown lifeline/i);

    expect(() =>
      parseFlowDsl(`timing
lifeline cpu "CPU" states [Idle, Busy]
at 5 cpu is Sleeping`)
    ).toThrow(/not declared/i);

    expect(() =>
      parseFlowDsl(`timing
range 50..10
lifeline cpu "CPU" states [Idle, Busy]`)
    ).toThrow(/range/i);

    const invalidCfg = validateFlowGraph({
      schemaVersion: 1,
      nodes: [],
      edges: [],
      timing: {
        lifelines: [
          {
            id: 'cpu',
            label: 'CPU',
            states: [],
            changes: [],
          },
        ],
      },
    });
    expect(invalidCfg.valid).toBe(false);
    expect(invalidCfg.issues.some((i) => i.code === 'INVALID_TIMING')).toBe(true);
  });
});
