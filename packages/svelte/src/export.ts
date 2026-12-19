import { Export, type ExportOptions } from '@pallattu/export';
import { isBrowserDom, type InstanceCallback, type SvelteActionReturn } from './types.js';

/** Parameters accepted by the `exportPanel` Svelte action. */
export type ExportActionParams = ExportOptions & InstanceCallback<Export>;

/**
 * Svelte action mounting a standalone `@pallattu/export` panel onto a container element.
 * SSR-safe: returns no-op lifecycle hooks when `document` is unavailable.
 */
export function exportPanel(
  node: HTMLElement,
  params: ExportActionParams = {}
): SvelteActionReturn<ExportActionParams> {
  if (!isBrowserDom()) {
    return {};
  }

  let { onInstance, ...initialOptions } = params;
  const instance = new Export(node, initialOptions);
  onInstance?.(instance);

  return {
    update(nextParams = {}) {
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

/** @deprecated Use `ExportActionParams` instead. */
export type PallattuExportActionParams = ExportActionParams;

/** @deprecated Use `exportPanel` instead. */
export const pallattuExport = exportPanel;
