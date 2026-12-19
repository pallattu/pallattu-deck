import { FlowCore, createFlow } from '../flow-core.js';
import { packetFlowRenderer } from '../render-packet.js';
import type { FlowPacketDiagram } from '../types.js';
import type { FlowOptions } from '../ui-types.js';

export type PacketFlowOptions = Omit<FlowOptions, 'nodes' | 'edges' | 'packet'> & {
  packet: FlowPacketDiagram;
  nodes?: FlowOptions['nodes'];
  edges?: FlowOptions['edges'];
};

export const packetFlowRenderers = [packetFlowRenderer] as const;

/** Mounts a standalone packet bit-field diagram bundling only core + packet renderer. */
export function createPacketFlow(
  container: HTMLElement,
  options: PacketFlowOptions
): FlowCore {
  return createFlow(
    container,
    {
      ...options,
      nodes: options.nodes ?? [],
      edges: options.edges ?? [],
    },
    { renderers: packetFlowRenderers }
  );
}

export { packetFlowRenderer };
export {
  layoutPacketDiagram,
  buildPacketSvgMarkup,
  type BuildPacketSvgOptions,
  type PacketBlockLayout,
  type PacketDiagramLayout,
  type PacketRowOffsetLabel,
  type PacketRulerTick,
} from '../packet.js';
export type { FlowPacketDiagram, FlowPacketField } from '../types.js';
export { FlowCore, PallattuFlowCore, createFlow } from '../flow-core.js';
