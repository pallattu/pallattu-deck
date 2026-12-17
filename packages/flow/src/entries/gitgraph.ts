import { PallattuFlowCore, createFlow } from '../flow-core.js';
import { gitGraphFlowRenderer } from '../render-gitgraph.js';
import type { FlowGitGraph } from '../types.js';
import type { PallattuFlowOptions } from '../ui-types.js';

export type GitGraphFlowOptions = Omit<PallattuFlowOptions, 'nodes' | 'edges' | 'gitGraph'> & {
  gitGraph: FlowGitGraph;
  nodes?: PallattuFlowOptions['nodes'];
  edges?: PallattuFlowOptions['edges'];
};

export const gitGraphFlowRenderers = [gitGraphFlowRenderer] as const;

/** Mounts a standalone git graph diagram bundling only core + gitgraph renderer. */
export function createGitGraphFlow(
  container: HTMLElement,
  options: GitGraphFlowOptions
): PallattuFlowCore {
  return createFlow(
    container,
    {
      ...options,
      nodes: options.nodes ?? [],
      edges: options.edges ?? [],
    },
    { renderers: gitGraphFlowRenderers }
  );
}

export { gitGraphFlowRenderer };
export {
  layoutGitGraph,
  buildGitGraphSvgMarkup,
  type BuildGitGraphSvgOptions,
  type GitBranchTrackLayout,
  type GitCommitLayout,
  type GitEdgeLayout,
  type GitGraphLayout,
} from '../gitgraph.js';
export type {
  FlowGitBranch,
  FlowGitCommit,
  FlowGitCommitType,
  FlowGitGraph,
} from '../types.js';
export { PallattuFlowCore, createFlow } from '../flow-core.js';
