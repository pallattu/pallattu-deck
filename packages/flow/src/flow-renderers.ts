import type { FlowSpecialRendererEntry } from './flow-registry.js';
import { gitGraphFlowRenderer } from './render-gitgraph.js';
import { journeyFlowRenderer } from './render-journey.js';
import { packetFlowRenderer } from './render-packet.js';
import { quadrantFlowRenderer } from './render-quadrant.js';
import { sequenceFlowRenderer } from './render-sequence.js';
import { timelineFlowRenderer } from './render-timeline.js';
import { timingFlowRenderer } from './render-timing.js';

/** Default special diagram renderer list bundled in full @pallattu/flow and @pallattu/flow/markdown. */
export const ALL_FLOW_SPECIAL_RENDERERS: readonly FlowSpecialRendererEntry[] = [
  sequenceFlowRenderer,
  gitGraphFlowRenderer,
  timelineFlowRenderer,
  journeyFlowRenderer,
  packetFlowRenderer,
  quadrantFlowRenderer,
  timingFlowRenderer,
];
