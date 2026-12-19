import { FlowCore, createFlow } from '../flow-core.js';
import { timelineFlowRenderer } from '../render-timeline.js';
import type { FlowTimelineDiagram } from '../types.js';
import type { FlowOptions } from '../ui-types.js';

export type TimelineFlowOptions = Omit<FlowOptions, 'nodes' | 'edges' | 'timeline'> & {
  timeline: FlowTimelineDiagram;
  nodes?: FlowOptions['nodes'];
  edges?: FlowOptions['edges'];
};

export const timelineFlowRenderers = [timelineFlowRenderer] as const;

/** Mounts a standalone timeline diagram bundling only core + timeline renderer. */
export function createTimelineFlow(
  container: HTMLElement,
  options: TimelineFlowOptions
): FlowCore {
  return createFlow(
    container,
    {
      ...options,
      nodes: options.nodes ?? [],
      edges: options.edges ?? [],
    },
    { renderers: timelineFlowRenderers }
  );
}

export { timelineFlowRenderer };
export {
  layoutTimelineDiagram,
  buildTimelineSvgMarkup,
  type BuildTimelineSvgOptions,
  type TimelineDiagramLayout,
  type TimelineEventLayout,
  type TimelinePeriodLayout,
  type TimelineSectionLayout,
} from '../timeline.js';
export type {
  FlowTimelineDiagram,
  FlowTimelinePeriod,
  FlowTimelineSection,
} from '../types.js';
export { FlowCore, PallattuFlowCore, createFlow } from '../flow-core.js';
