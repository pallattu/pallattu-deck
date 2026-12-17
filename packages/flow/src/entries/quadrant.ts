import { PallattuFlowCore, createFlow } from '../flow-core.js';
import { quadrantFlowRenderer } from '../render-quadrant.js';
import type { FlowQuadrantDiagram } from '../types.js';
import type { PallattuFlowOptions } from '../ui-types.js';

export type QuadrantFlowOptions = Omit<PallattuFlowOptions, 'nodes' | 'edges' | 'quadrant'> & {
  quadrant: FlowQuadrantDiagram;
  nodes?: PallattuFlowOptions['nodes'];
  edges?: PallattuFlowOptions['edges'];
};

export const quadrantFlowRenderers = [quadrantFlowRenderer] as const;

/** Mounts a standalone quadrant priority matrix bundling only core + quadrant renderer. */
export function createQuadrantFlow(
  container: HTMLElement,
  options: QuadrantFlowOptions
): PallattuFlowCore {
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
export { PallattuFlowCore, createFlow } from '../flow-core.js';
