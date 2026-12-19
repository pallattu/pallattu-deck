import {
  Deck,
  type DeckConfig,
  type DeckMode,
  type DeckOptions,
  type FilterRule,
} from '@pallattu/deck';
import { isBrowserDom, type InstanceCallback, type SvelteActionReturn } from './types.js';

/** Parameters accepted by the `deck` Svelte action. */
export interface DeckActionParams extends DeckOptions, InstanceCallback<Deck> {
  onChange?: (config: DeckConfig) => void;
  onModeChange?: (mode: DeckMode) => void;
  onFilterChange?: (filters: FilterRule[]) => void;
}

/**
 * Svelte action mounting `@pallattu/deck` Studio onto a container element.
 * SSR-safe: returns no-op lifecycle hooks when `document` is unavailable.
 */
export function deck(
  node: HTMLElement,
  params: DeckActionParams = {}
): SvelteActionReturn<DeckActionParams> {
  if (!isBrowserDom()) {
    return {};
  }

  let { onInstance, onChange, onModeChange, onFilterChange, ...prev } = params;
  const instance = new Deck(prev);

  instance.on('change', ({ config }) => onChange?.(config));
  instance.on('modeChange', ({ mode }) => onModeChange?.(mode));
  instance.on('filterChange', ({ filters }) => onFilterChange?.(filters));

  instance.mount(node);
  onInstance?.(instance);

  return {
    update(next = {}) {
      const {
        onInstance: nextOnInstance,
        onChange: nextOnChange,
        onModeChange: nextOnModeChange,
        onFilterChange: nextOnFilterChange,
        ...rest
      } = next;

      onChange = nextOnChange;
      onModeChange = nextOnModeChange;
      onFilterChange = nextOnFilterChange;

      if (nextOnInstance && nextOnInstance !== onInstance) {
        onInstance = nextOnInstance;
        onInstance(instance);
      }
      if (rest.mode && rest.mode !== prev.mode) {
        instance.setMode(rest.mode);
      }
      if (rest.theme && rest.theme !== prev.theme) {
        instance.setTheme(rest.theme);
      }
      if (rest.themeTokens !== prev.themeTokens) {
        instance.setThemeTokens(rest.themeTokens);
      }
      if (rest.density && rest.density !== prev.density) {
        instance.setDensity(rest.density);
      }
      if (typeof rest.showToolbar === 'boolean' && rest.showToolbar !== prev.showToolbar) {
        instance.setShowToolbar(rest.showToolbar);
      }
      if (rest.datasets && rest.datasets !== prev.datasets) {
        for (const ds of rest.datasets) {
          instance.registerDataset(ds);
        }
      }
      prev = rest;
    },
    destroy() {
      instance.destroy();
      onInstance?.(null);
    },
  };
}

/** @deprecated Use `DeckActionParams` instead. */
export type PallattuDeckActionParams = DeckActionParams;

/** @deprecated Use `deck` instead. */
export const pallattuDeck = deck;
