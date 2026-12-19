import { FlowCore, PallattuFlowCore, createFlow } from './flow-core.js';
import type { FlowCoreConfig } from './flow-registry.js';
import { ALL_FLOW_SPECIAL_RENDERERS } from './flow-renderers.js';
import type { FlowOptions } from './ui-types.js';

export { FlowCore, PallattuFlowCore, createFlow };

/** Full-bundle interactive flow canvas preloaded with all built-in diagram renderers. */
export class Flow extends FlowCore {
  constructor(container: HTMLElement, options: FlowOptions, config?: FlowCoreConfig) {
    super(container, options, {
      renderers: config?.renderers ?? ALL_FLOW_SPECIAL_RENDERERS,
    });
  }
}

/** @deprecated Use `Flow` instead. */
export { Flow as PallattuFlow };
