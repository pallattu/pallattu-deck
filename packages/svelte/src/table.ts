import { Table, type TableOptions } from '@pallattu/table';
import { isBrowserDom, type InstanceCallback, type SvelteActionReturn } from './types.js';

/** Parameters accepted by the `table` Svelte action. */
export type TableActionParams = TableOptions & InstanceCallback<Table>;

/**
 * Svelte action mounting a standalone `@pallattu/table` instance onto a container element.
 * SSR-safe: returns no-op lifecycle hooks when `document` is unavailable.
 */
export function table(
  node: HTMLElement,
  params: TableActionParams
): SvelteActionReturn<TableActionParams> {
  if (!isBrowserDom()) {
    return {};
  }

  let { onInstance, ...initialOptions } = params;
  const instance = new Table(node, initialOptions);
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

/** @deprecated Use `TableActionParams` instead. */
export type PallattuTableActionParams = TableActionParams;

/** @deprecated Use `table` instead. */
export const pallattuTable = table;
