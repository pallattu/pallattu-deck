import { Form, type FormOptions } from '@pallattu/forms';
import { isBrowserDom, type InstanceCallback, type SvelteActionReturn } from './types.js';

/** Parameters accepted by the `form` Svelte action. */
export type FormActionParams = FormOptions & InstanceCallback<Form>;

/**
 * Svelte action mounting a standalone `@pallattu/forms` renderer onto a container element.
 * SSR-safe: returns no-op lifecycle hooks when `document` is unavailable.
 */
export function form(
  node: HTMLElement,
  params: FormActionParams
): SvelteActionReturn<FormActionParams> {
  if (!isBrowserDom()) {
    return {};
  }

  let { onInstance, ...initialOptions } = params;
  const instance = new Form(node, initialOptions);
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

/** @deprecated Use `FormActionParams` instead. */
export type PallattuFormActionParams = FormActionParams;

/** @deprecated Use `form` instead. */
export const pallattuForm = form;
