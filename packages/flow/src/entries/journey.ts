import { PallattuFlowCore, createFlow } from '../flow-core.js';
import { journeyFlowRenderer } from '../render-journey.js';
import type { FlowJourneyDiagram } from '../types.js';
import type { PallattuFlowOptions } from '../ui-types.js';

export type JourneyFlowOptions = Omit<PallattuFlowOptions, 'nodes' | 'edges' | 'journey'> & {
  journey: FlowJourneyDiagram;
  nodes?: PallattuFlowOptions['nodes'];
  edges?: PallattuFlowOptions['edges'];
};

export const journeyFlowRenderers = [journeyFlowRenderer] as const;

/** Mounts a standalone user journey map bundling only core + journey renderer. */
export function createJourneyFlow(
  container: HTMLElement,
  options: JourneyFlowOptions
): PallattuFlowCore {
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
export { PallattuFlowCore, createFlow } from '../flow-core.js';
