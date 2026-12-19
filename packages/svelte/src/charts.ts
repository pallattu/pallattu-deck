import { Chart, type ChartOptions } from '@pallattu/charts';
import { isBrowserDom, type InstanceCallback, type SvelteActionReturn } from './types.js';

/** Parameters accepted by the `chart` Svelte action. */
export type ChartActionParams = ChartOptions & InstanceCallback<Chart>;

/**
 * Svelte action mounting a standalone `@pallattu/charts` instance onto a container element.
 * SSR-safe: returns no-op lifecycle hooks when `document` is unavailable.
 */
export function chart(
  node: HTMLElement,
  params: ChartActionParams
): SvelteActionReturn<ChartActionParams> {
  if (!isBrowserDom()) {
    return {};
  }

  let { onInstance, ...initialOptions } = params;
  const instance = new Chart(node, initialOptions);
  onInstance?.(instance);

  return {
    update(nextParams) {
      const { onInstance: nextOnInstance, ...nextOptions } = nextParams;
      if (nextOnInstance && nextOnInstance !== onInstance) {
        onInstance = nextOnInstance;
        onInstance(instance);
      }
      instance.update(nextOptions);
    },
    destroy() {
      instance.destroy();
      onInstance?.(null);
    },
  };
}

/** @deprecated Use `ChartActionParams` instead. */
export type PallattuChartActionParams = ChartActionParams;

/** @deprecated Use `chart` instead. */
export const pallattuChart = chart;
