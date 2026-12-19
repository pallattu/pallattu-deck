import { Flow, type FlowOptions } from '@pallattu/flow';
import { isBrowserDom, type InstanceCallback, type SvelteActionReturn } from './types.js';

function normalizeFlowUpdateOptions(options: FlowOptions): Partial<FlowOptions> {
  return {
    ...options,
    sequence: options.sequence,
    gitGraph: options.gitGraph,
    timeline: options.timeline,
    journey: options.journey,
    packet: options.packet,
    quadrant: options.quadrant,
    timing: options.timing,
    layoutMode: options.layoutMode,
    diagramKind: options.diagramKind,
    onChange: options.onChange,
    onSelect: options.onSelect,
    onConnect: options.onConnect,
    onViewportChange: options.onViewportChange,
    onFullscreenChange: options.onFullscreenChange,
    onError: options.onError,
  };
}

/** Parameters accepted by the `flow` Svelte action. */
export type FlowActionParams = FlowOptions & InstanceCallback<Flow>;

/**
 * Svelte action mounting a standalone `@pallattu/flow` canvas onto a container element.
 * SSR-safe: returns no-op lifecycle hooks when `document` is unavailable.
 */
export function flow(
  node: HTMLElement,
  params: FlowActionParams
): SvelteActionReturn<FlowActionParams> {
  if (!isBrowserDom()) {
    return {};
  }

  let { onInstance, ...initialOptions } = params;
  const instance = new Flow(node, initialOptions);
  onInstance?.(instance);

  return {
    update(nextParams) {
      const { onInstance: nextOnInstance, ...nextOptions } = nextParams;
      if (nextOnInstance && nextOnInstance !== onInstance) {
        onInstance = nextOnInstance;
        onInstance(instance);
      }
      instance.update(normalizeFlowUpdateOptions(nextOptions));
    },
    destroy() {
      instance.destroy();
      onInstance?.(null);
    },
  };
}

/** @deprecated Use `FlowActionParams` instead. */
export type PallattuFlowActionParams = FlowActionParams;

/** @deprecated Use `flow` instead. */
export const pallattuFlow = flow;
