import { PallattuFlowCore, createFlow } from '../flow-core.js';
import { timingFlowRenderer } from '../render-timing.js';
import type { FlowTimingDiagram } from '../types.js';
import type { PallattuFlowOptions } from '../ui-types.js';

export type TimingFlowOptions = Omit<PallattuFlowOptions, 'nodes' | 'edges' | 'timing'> & {
  timing: FlowTimingDiagram;
  nodes?: PallattuFlowOptions['nodes'];
  edges?: PallattuFlowOptions['edges'];
};

export const timingFlowRenderers = [timingFlowRenderer] as const;

/** Mounts a standalone UML timing diagram bundling only core + timing renderer. */
export function createTimingFlow(
  container: HTMLElement,
  options: TimingFlowOptions
): PallattuFlowCore {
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
export { PallattuFlowCore, createFlow } from '../flow-core.js';
