import { Diff, type DiffOptions } from '@pallattu/diff';
import { isBrowserDom, type InstanceCallback, type SvelteActionReturn } from './types.js';

/** Parameters accepted by the `diff` Svelte action. */
export type DiffActionParams = DiffOptions & InstanceCallback<Diff>;

/**
 * Svelte action mounting a standalone `@pallattu/diff` viewer onto a container element.
 * SSR-safe: returns no-op lifecycle hooks when `document` is unavailable.
 */
export function diff(
  node: HTMLElement,
  params: DiffActionParams
): SvelteActionReturn<DiffActionParams> {
  if (!isBrowserDom()) {
    return {};
  }

  let { onInstance, ...initialOptions } = params;
  const instance = new Diff(node, initialOptions);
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

/** @deprecated Use `DiffActionParams` instead. */
export type PallattuDiffActionParams = DiffActionParams;

/** @deprecated Use `diff` instead. */
export const pallattuDiff = diff;
