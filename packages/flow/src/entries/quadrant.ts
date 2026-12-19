import { FlowCore, createFlow } from '../flow-core.js';
import { quadrantFlowRenderer } from '../render-quadrant.js';
import type { FlowQuadrantDiagram } from '../types.js';
import type { FlowOptions } from '../ui-types.js';

export type QuadrantFlowOptions = Omit<FlowOptions, 'nodes' | 'edges' | 'quadrant'> & {
  quadrant: FlowQuadrantDiagram;
  nodes?: FlowOptions['nodes'];
  edges?: FlowOptions['edges'];
};

export const quadrantFlowRenderers = [quadrantFlowRenderer] as const;

/** Mounts a standalone quadrant priority matrix bundling only core + quadrant renderer. */
export function createQuadrantFlow(
  container: HTMLElement,
  options: QuadrantFlowOptions
): FlowCore {
  return createFlow(
    container,
    {
      ...options,
      nodes: options.nodes ?? [],
      edges: options.edges ?? [],
    },
    { renderers: quadrantFlowRenderers }
  );
}

export { quadrantFlowRenderer };
export {
  layoutQuadrantDiagram,
  buildQuadrantSvgMarkup,
  type BuildQuadrantSvgOptions,
  type QuadrantCellLayout,
  type QuadrantDiagramLayout,
  type QuadrantPointLayout,
} from '../quadrant.js';
export type { FlowQuadrantDiagram, FlowQuadrantPoint } from '../types.js';
export { FlowCore, PallattuFlowCore, createFlow } from '../flow-core.js';
