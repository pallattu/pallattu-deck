import { Query, type QueryOptions } from '@pallattu/query';
import { isBrowserDom, type InstanceCallback, type SvelteActionReturn } from './types.js';

/** Parameters accepted by the `query` Svelte action. */
export type QueryActionParams = QueryOptions & InstanceCallback<Query>;

/**
 * Svelte action mounting a standalone `@pallattu/query` builder onto a container element.
 * SSR-safe: returns no-op lifecycle hooks when `document` is unavailable.
 */
export function query(
  node: HTMLElement,
  params: QueryActionParams
): SvelteActionReturn<QueryActionParams> {
  if (!isBrowserDom()) {
    return {};
  }

  let { onInstance, ...initialOptions } = params;
  const instance = new Query(node, initialOptions);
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

/** @deprecated Use `QueryActionParams` instead. */
export type PallattuQueryActionParams = QueryActionParams;

/** @deprecated Use `query` instead. */
export const pallattuQuery = query;
