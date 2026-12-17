import { describe, expect, it, afterEach } from 'vitest';
import {
  PallattuFlow,
  buildFlowSvgMarkup as buildFullFlowSvgMarkup,
  type FlowGraphConfig,
} from '../src/index.js';
import {
  PallattuFlowCore,
  buildFlowSvgMarkup as buildCoreFlowSvgMarkup,
  createFlow,
  getRegisteredFlowDiagrams,
  getRegisteredFlowRenderer,
  isFlowDiagramRegistered,
  registerFlowRenderers,
  unregisterFlowRenderers,
} from '../src/entries/core.js';
import {
  createSequenceFlow,
  sequenceFlowRenderer,
  buildSequenceSvgMarkup,
} from '../src/entries/sequence.js';
import {
  createGitGraphFlow,
  gitGraphFlowRenderer,
  buildGitGraphSvgMarkup,
} from '../src/entries/gitgraph.js';
import {
  createTimelineFlow,
  timelineFlowRenderer,
  buildTimelineSvgMarkup,
} from '../src/entries/timeline.js';
import {
  createJourneyFlow,
  journeyFlowRenderer,
  buildJourneySvgMarkup,
} from '../src/entries/journey.js';
import {
  createPacketFlow,
  packetFlowRenderer,
  buildPacketSvgMarkup,
} from '../src/entries/packet.js';
import {
  createQuadrantFlow,
  quadrantFlowRenderer,
  buildQuadrantSvgMarkup,
} from '../src/entries/quadrant.js';
import {
  createTimingFlow,
  timingFlowRenderer,
  buildTimingSvgMarkup,
} from '../src/entries/timing.js';

afterEach(() => {
  unregisterFlowRenderers();
});

const basicFlowConfig: FlowGraphConfig = {
  schemaVersion: 1,
  direction: 'LR',
  nodes: [
    { id: 'a', label: 'Start', x: 20, y: 20 },
    { id: 'b', label: 'Done', x: 240, y: 20 },
  ],
  edges: [{ id: 'e1', sourceNodeId: 'a', targetNodeId: 'b' }],
};

describe('@pallattu/flow modular subpaths and renderer registry', () => {
  it('renders standard node/edge flowcharts from @pallattu/flow/core without special renderers', () => {
    const svg = buildCoreFlowSvgMarkup(basicFlowConfig);
    expect(svg).toContain('<svg');
    expect(svg).toContain('Start');
    expect(svg).toContain('Done');
    expect(PallattuFlowCore).toBeTypeOf('function');
    expect(createFlow).toBeTypeOf('function');
  });

  it('throws a clear error from core buildFlowSvgMarkup when a special renderer is unregistered, and succeeds once registered or passed explicitly', () => {
    const seqGraph = {
      nodes: [],
      edges: [],
      sequence: {
        participants: [
          { id: 'client', label: 'Client' },
          { id: 'api', label: 'API' },
        ],
        messages: [
          { id: 'm1', from: 'client', to: 'api', label: 'GET /health' },
        ],
      },
    };

    expect(() => buildCoreFlowSvgMarkup(seqGraph)).toThrow(
      /Renderer for "sequence" diagram is not registered/
    );

    const inlineSvg = buildCoreFlowSvgMarkup(seqGraph, {
      renderers: [sequenceFlowRenderer],
    });
    expect(inlineSvg).toContain('GET /health');

    registerFlowRenderers([sequenceFlowRenderer]);
    expect(isFlowDiagramRegistered('sequence')).toBe(true);
    expect(getRegisteredFlowDiagrams()).toEqual(['sequence']);
    expect(getRegisteredFlowRenderer('sequence')).toBe(sequenceFlowRenderer);

    const regSvg = buildCoreFlowSvgMarkup(seqGraph);
    expect(regSvg).toContain('GET /health');

    unregisterFlowRenderers(['sequence']);
    expect(isFlowDiagramRegistered('sequence')).toBe(false);
    expect(getRegisteredFlowDiagrams()).toEqual([]);
  });

  it('exposes factory helpers and renderer entries across all seven special subpath entries', () => {
    expect(createSequenceFlow).toBeTypeOf('function');
    expect(createGitGraphFlow).toBeTypeOf('function');
    expect(createTimelineFlow).toBeTypeOf('function');
    expect(createJourneyFlow).toBeTypeOf('function');
    expect(createPacketFlow).toBeTypeOf('function');
    expect(createQuadrantFlow).toBeTypeOf('function');
    expect(createTimingFlow).toBeTypeOf('function');

    expect(sequenceFlowRenderer.kind).toBe('sequence');
    expect(gitGraphFlowRenderer.kind).toBe('gitgraph');
    expect(timelineFlowRenderer.kind).toBe('timeline');
    expect(journeyFlowRenderer.kind).toBe('journey');
    expect(packetFlowRenderer.kind).toBe('packet');
    expect(quadrantFlowRenderer.kind).toBe('quadrant');
    expect(timingFlowRenderer.kind).toBe('timing');

    expect(
      buildSequenceSvgMarkup({
        participants: [
          { id: 'u', label: 'User' },
          { id: 's', label: 'Service' },
        ],
        messages: [{ id: 'm1', from: 'u', to: 's', label: 'Run' }],
      })
    ).toContain('Run');

    expect(
      buildGitGraphSvgMarkup({
        branches: [{ name: 'main' }],
        commits: [{ id: 'c1', branch: 'main', label: 'init' }],
      })
    ).toContain('main');

    expect(
      buildTimelineSvgMarkup({
        sections: [{ id: 's1', title: 'Q1', periods: [{ id: 'p1', label: 'Jan', events: ['Ship'] }] }],
      })
    ).toContain('Ship');

    expect(
      buildJourneySvgMarkup({
        sections: [{ id: 's1', title: 'Visit', tasks: [{ id: 't1', label: 'Sign in', score: 4, actors: ['User'] }] }],
      })
    ).toContain('Sign in');

    expect(
      buildPacketSvgMarkup({
        bitsPerRow: 16,
        fields: [{ id: 'f1', startBit: 0, endBit: 7, label: 'Type' }],
      })
    ).toContain('Type');

    expect(
      buildQuadrantSvgMarkup({
        quadrants: ['Do', 'Plan', 'Delegate', 'Drop'],
        xAxis: ['Low Effort', 'High Effort'],
        yAxis: ['Low Impact', 'High Impact'],
        points: [{ id: 'p1', label: 'Cache', x: 0.25, y: 0.85 }],
      })
    ).toContain('Cache');

    expect(
      buildTimingSvgMarkup({
        ticks: ['0ms', '10ms'],
        lifelines: [
          {
            id: 'bus',
            label: 'Bus',
            states: ['Idle', 'Busy'],
            changes: [
              { tick: 0, state: 'Idle' },
              { tick: 1, state: 'Busy' },
            ],
          },
        ],
      })
    ).toContain('Busy');
  });

  it('preserves full backwards compatibility on root PallattuFlow and root buildFlowSvgMarkup', () => {
    expect(PallattuFlow.prototype).toBeInstanceOf(PallattuFlowCore);
    const fullQuadSvg = buildFullFlowSvgMarkup({
      nodes: [],
      edges: [],
      quadrant: {
        quadrants: ['Q1', 'Q2', 'Q3', 'Q4'],
        points: [{ id: 'p1', label: 'Zero Config', x: 0.7, y: 0.8 }],
      },
    });
    expect(fullQuadSvg).toContain('Zero Config');
  });
});
