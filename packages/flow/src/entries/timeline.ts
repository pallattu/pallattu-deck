import { PallattuFlowCore, createFlow } from '../flow-core.js';
import { timelineFlowRenderer } from '../render-timeline.js';
import type { FlowTimelineDiagram } from '../types.js';
import type { PallattuFlowOptions } from '../ui-types.js';

export type TimelineFlowOptions = Omit<PallattuFlowOptions, 'nodes' | 'edges' | 'timeline'> & {
  timeline: FlowTimelineDiagram;
  nodes?: PallattuFlowOptions['nodes'];
  edges?: PallattuFlowOptions['edges'];
};

export const timelineFlowRenderers = [timelineFlowRenderer] as const;

/** Mounts a standalone timeline diagram bundling only core + timeline renderer. */
export function createTimelineFlow(
  container: HTMLElement,
  options: TimelineFlowOptions
): PallattuFlowCore {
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
export { PallattuFlowCore, createFlow } from '../flow-core.js';
