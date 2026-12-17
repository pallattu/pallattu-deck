import { PallattuFlowCore, createFlow } from './flow-core.js';
import type { FlowCoreConfig } from './flow-registry.js';
import { ALL_FLOW_SPECIAL_RENDERERS } from './flow-renderers.js';
import type { PallattuFlowOptions } from './ui-types.js';

export { PallattuFlowCore, createFlow };

/** Full-bundle interactive flow canvas preloaded with all built-in diagram renderers. */
export class PallattuFlow extends PallattuFlowCore {
  constructor(container: HTMLElement, options: PallattuFlowOptions, config?: FlowCoreConfig) {
    super(container, options, {
      renderers: config?.renderers ?? ALL_FLOW_SPECIAL_RENDERERS,
    });
  }
}
