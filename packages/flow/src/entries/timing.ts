import { FlowCore, createFlow } from '../flow-core.js';
import { timingFlowRenderer } from '../render-timing.js';
import type { FlowTimingDiagram } from '../types.js';
import type { FlowOptions } from '../ui-types.js';

export type TimingFlowOptions = Omit<FlowOptions, 'nodes' | 'edges' | 'timing'> & {
  timing: FlowTimingDiagram;
  nodes?: FlowOptions['nodes'];
  edges?: FlowOptions['edges'];
};

export const timingFlowRenderers = [timingFlowRenderer] as const;

/** Mounts a standalone UML timing diagram bundling only core + timing renderer. */
export function createTimingFlow(
  container: HTMLElement,
  options: TimingFlowOptions
): FlowCore {
  return createFlow(
    container,
    {
      ...options,
      nodes: options.nodes ?? [],
      edges: options.edges ?? [],
    },
    { renderers: timingFlowRenderers }
  );
}

export { timingFlowRenderer };
export {
  layoutTimingDiagram,
  buildTimingSvgMarkup,
  type BuildTimingSvgOptions,
  type TimingConstraintLayout,
  type TimingDiagramLayout,
  type TimingLifelineLayout,
  type TimingMessageLayout,
  type TimingPointMarker,
  type TimingStateRowLayout,
  type TimingTickLayout,
} from '../timing.js';
export type {
  FlowTimingChange,
  FlowTimingConstraint,
  FlowTimingDiagram,
  FlowTimingLifeline,
  FlowTimingMessage,
} from '../types.js';
export { FlowCore, PallattuFlowCore, createFlow } from '../flow-core.js';
