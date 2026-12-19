import { Schedule, type ScheduleOptions } from '@pallattu/schedule';
import { isBrowserDom, type InstanceCallback, type SvelteActionReturn } from './types.js';

/** Parameters accepted by the `schedule` Svelte action. */
export type ScheduleActionParams = ScheduleOptions &
  InstanceCallback<Schedule>;

/**
 * Svelte action mounting a standalone `@pallattu/schedule` timeline onto a container element.
 * SSR-safe: returns no-op lifecycle hooks when `document` is unavailable.
 */
export function schedule(
  node: HTMLElement,
  params: ScheduleActionParams
): SvelteActionReturn<ScheduleActionParams> {
  if (!isBrowserDom()) {
    return {};
  }

  let { onInstance, ...initialOptions } = params;
  const instance = new Schedule(node, initialOptions);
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

/** @deprecated Use `ScheduleActionParams` instead. */
export type PallattuScheduleActionParams = ScheduleActionParams;

/** @deprecated Use `schedule` instead. */
export const pallattuSchedule = schedule;
