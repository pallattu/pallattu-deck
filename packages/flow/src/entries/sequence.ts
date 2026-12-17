import { PallattuFlowCore, createFlow } from '../flow-core.js';
import { sequenceFlowRenderer } from '../render-sequence.js';
import type { FlowSequenceDiagram } from '../types.js';
import type { PallattuFlowOptions } from '../ui-types.js';

export type SequenceFlowOptions = Omit<PallattuFlowOptions, 'nodes' | 'edges' | 'sequence'> & {
  sequence: FlowSequenceDiagram;
  nodes?: PallattuFlowOptions['nodes'];
  edges?: PallattuFlowOptions['edges'];
};

export const sequenceFlowRenderers = [sequenceFlowRenderer] as const;

/** Mounts a standalone sequence diagram bundling only core + sequence renderer. */
export function createSequenceFlow(
  container: HTMLElement,
  options: SequenceFlowOptions
): PallattuFlowCore {
  return createFlow(
    container,
    {
      ...options,
      nodes: options.nodes ?? [],
      edges: options.edges ?? [],
    },
    { renderers: sequenceFlowRenderers }
  );
}

export { sequenceFlowRenderer };
export {
  layoutSequenceDiagram,
  buildSequenceSvgMarkup,
  type BuildSequenceSvgOptions,
  type SequenceActivationLayout,
  type SequenceDiagramLayout,
  type SequenceFrameLayout,
  type SequenceMessageLayout,
  type SequenceNoteLayout,
  type SequenceParticipantLayout,
} from '../sequence.js';
export type {
  FlowSequenceArrowStyle,
  FlowSequenceDiagram,
  FlowSequenceFrame,
  FlowSequenceFrameDivider,
  FlowSequenceFrameKind,
  FlowSequenceMessage,
  FlowSequenceNote,
  FlowSequenceNotePlacement,
  FlowSequenceParticipant,
  FlowSequenceParticipantKind,
} from '../types.js';
export { PallattuFlowCore, createFlow } from '../flow-core.js';
