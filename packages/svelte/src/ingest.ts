import { Ingest, type IngestOptions } from '@pallattu/ingest';
import { isBrowserDom, type InstanceCallback, type SvelteActionReturn } from './types.js';

/** Parameters accepted by the `ingest` Svelte action. */
export type IngestActionParams = IngestOptions & InstanceCallback<Ingest>;

/**
 * Svelte action mounting a standalone `@pallattu/ingest` wizard onto a container element.
 * SSR-safe: returns no-op lifecycle hooks when `document` is unavailable.
 */
export function ingest(
  node: HTMLElement,
  params: IngestActionParams
): SvelteActionReturn<IngestActionParams> {
  if (!isBrowserDom()) {
    return {};
  }

  let { onInstance, ...initialOptions } = params;
  const instance = new Ingest(node, initialOptions);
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

/** @deprecated Use `IngestActionParams` instead. */
export type PallattuIngestActionParams = IngestActionParams;

/** @deprecated Use `ingest` instead. */
export const pallattuIngest = ingest;
