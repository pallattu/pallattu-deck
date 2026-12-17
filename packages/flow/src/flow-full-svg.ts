import {
  buildFlowSvgMarkup as buildCoreFlowSvgMarkup,
  exportFlowPngDataUrl as exportCoreFlowPngDataUrl,
  type BuildFlowSvgOptions,
} from './export-svg.js';
import { ALL_FLOW_SPECIAL_RENDERERS } from './flow-renderers.js';
import type {
  FlowEdge,
  FlowGitGraph,
  FlowGroup,
  FlowJourneyDiagram,
  FlowLayoutMode,
  FlowNode,
  FlowPacketDiagram,
  FlowQuadrantDiagram,
  FlowSequenceDiagram,
  FlowTimelineDiagram,
  FlowTimingDiagram,
} from './types.js';

/** Side-effect-free wrapper bundling all specialized SVG renderers for full @pallattu/flow and @pallattu/flow/markdown. */
export function buildFlowSvgMarkup(
  graph: {
    nodes: readonly FlowNode[];
    edges: readonly FlowEdge[];
    groups?: readonly FlowGroup[];
    layoutMode?: FlowLayoutMode;
    sequence?: FlowSequenceDiagram;
    gitGraph?: FlowGitGraph;
    timeline?: FlowTimelineDiagram;
    journey?: FlowJourneyDiagram;
    packet?: FlowPacketDiagram;
    quadrant?: FlowQuadrantDiagram;
    timing?: FlowTimingDiagram;
  },
  options: BuildFlowSvgOptions = {}
): string {
  return buildCoreFlowSvgMarkup(graph, {
    ...options,
    renderers: options.renderers ?? ALL_FLOW_SPECIAL_RENDERERS,
  });
}

/** Side-effect-free wrapper exporting PNG data URLs with all specialized SVG renderers loaded. */
export function exportFlowPngDataUrl(
  svgMarkup: string,
  width = 1200,
  height = 800
): Promise<string> {
  return exportCoreFlowPngDataUrl(svgMarkup, width, height);
}
