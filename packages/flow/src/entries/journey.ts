import { FlowCore, createFlow } from '../flow-core.js';
import { journeyFlowRenderer } from '../render-journey.js';
import type { FlowJourneyDiagram } from '../types.js';
import type { FlowOptions } from '../ui-types.js';

export type JourneyFlowOptions = Omit<FlowOptions, 'nodes' | 'edges' | 'journey'> & {
  journey: FlowJourneyDiagram;
  nodes?: FlowOptions['nodes'];
  edges?: FlowOptions['edges'];
};

export const journeyFlowRenderers = [journeyFlowRenderer] as const;

/** Mounts a standalone user journey map bundling only core + journey renderer. */
export function createJourneyFlow(
  container: HTMLElement,
  options: JourneyFlowOptions
): FlowCore {
  return createFlow(
    container,
    {
      ...options,
      nodes: options.nodes ?? [],
      edges: options.edges ?? [],
    },
    { renderers: journeyFlowRenderers }
  );
}

export { journeyFlowRenderer };
export {
  layoutJourneyDiagram,
  buildJourneySvgMarkup,
  type BuildJourneySvgOptions,
  type JourneyActorLegendItem,
  type JourneyDiagramLayout,
  type JourneySectionLayout,
  type JourneyTaskLayout,
} from '../journey.js';
export type {
  FlowJourneyDiagram,
  FlowJourneySection,
  FlowJourneyTask,
} from '../types.js';
export { FlowCore, PallattuFlowCore, createFlow } from '../flow-core.js';
