import { Deck } from './core/deck.js';
import type {
  DatasetDefinition,
  DeckConfig,
  DeckDensity,
  DeckDirection,
  DeckMode,
  DeckTheme,
} from './core/types.js';

export interface DeckElementAttributes {
  mode?: DeckMode;
  theme?: DeckTheme;
  density?: DeckDensity;
  dir?: DeckDirection;
  'show-toolbar'?: 'true' | 'false' | boolean;
  config?: string;
}

const BaseElement: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

function parseDirAttr(value: string | null): DeckDirection | undefined {
  return value === 'ltr' || value === 'rtl' ? value : undefined;
}

function parseDensityAttr(value: string | null): DeckDensity | undefined {
  return value === 'compact' || value === 'comfortable' || value === 'spacious'
    ? value
    : undefined;
}

export class DeckElement extends BaseElement {
  static observedAttributes = ['mode', 'theme', 'show-toolbar', 'config', 'density', 'dir'];

  private _deck: Deck | null = null;
  private _config: DeckConfig | string | undefined;
  private _datasets: DatasetDefinition[] = [];
  private _ownedDatasetIds = new Set<string>();
  private _lastMode: DeckMode | null = null;
  private _lastDir: DeckDirection | undefined;
  private _hasDirSnapshot = false;
  private _hasSnapshot = false;

  get deck(): Deck | null {
    return this._deck;
  }

  get config(): DeckConfig | string | undefined {
    return this._deck ? this._deck.exportConfig() : this._config;
  }

  set config(value: DeckConfig | string | undefined) {
    this._config = value;
    this._hasSnapshot = false;
    if (this._deck && value) {
      this._deck.loadConfig(value);
    }
  }

  get datasets(): DatasetDefinition[] {
    return this._datasets;
  }

  set datasets(value: DatasetDefinition[]) {
    const next = value ?? [];
    const nextIds = new Set(next.map((ds) => ds.id));
    if (this._deck) {
      for (const oldId of this._ownedDatasetIds) {
        if (!nextIds.has(oldId)) {
          this._deck.removeDataset(oldId);
        }
      }
      for (const ds of next) {
        this._deck.registerDataset(ds);
      }
    }
    this._datasets = next;
    this._ownedDatasetIds = nextIds;
  }

  connectedCallback(): void {
    if (this._deck) return;
    const mode = this._lastMode ?? (this.getAttribute('mode') as DeckMode | null) ?? 'view';
    const theme = this._hasSnapshot
      ? undefined
      : ((this.getAttribute('theme') as DeckTheme | null) ?? undefined);
    const density = this._hasSnapshot
      ? undefined
      : parseDensityAttr(this.getAttribute('density'));
    const dir = this._hasDirSnapshot
      ? this._lastDir
      : parseDirAttr(this.getAttribute('dir'));
    const showToolbarAttr = this.getAttribute('show-toolbar');
    const showToolbar = showToolbarAttr === null ? true : showToolbarAttr !== 'false';

    if (!this._config && !this._hasSnapshot) {
      const configAttr = this.getAttribute('config')?.trim();
      if (configAttr) {
        this._config = configAttr;
      } else {
        const scriptSlot = this.querySelector<HTMLScriptElement>(
          'script[type="application/json"]'
        );
        const slotJson = scriptSlot?.textContent?.trim();
        if (slotJson) {
          this._config = slotJson;
          scriptSlot?.remove();
        }
      }
    }

    this._ownedDatasetIds = new Set(this._datasets.map((ds) => ds.id));
    this._deck = new Deck({
      config: this._config,
      datasets: this._datasets,
      mode,
      theme,
      density,
      dir,
      showToolbar,
    });

    this._deck.on('change', ({ config }) => {
      this.dispatchEvent(new CustomEvent('pd-change', { detail: { config }, bubbles: true }));
    });
    this._deck.on('save', ({ config }) => {
      this.dispatchEvent(new CustomEvent('pd-save', { detail: { config }, bubbles: true }));
    });

    this._deck.mount(this);
  }

  disconnectedCallback(): void {
    if (!this._deck) return;
    this._config = this._deck.exportConfig();
    this._lastMode = this._deck.getMode();
    this._lastDir = this._deck.getDir();
    this._hasDirSnapshot = true;
    this._hasSnapshot = true;
    this._deck.destroy();
    this._deck = null;
  }

  attributeChangedCallback(name: string, _oldValue: string | null, newValue: string | null): void {
    if (name === 'mode') {
      const resolved: DeckMode = newValue === 'edit' ? 'edit' : 'view';
      if (this._deck) {
        this._deck.setMode(resolved);
      } else {
        this._lastMode = resolved;
      }
      return;
    }

    if (name === 'theme') {
      const resolved: DeckTheme = newValue && newValue.trim() ? newValue.trim() : 'light';
      if (this._deck) {
        this._deck.setTheme(resolved);
      } else if (this._config && typeof this._config === 'object') {
        this._config = { ...this._config, theme: resolved };
      }
      return;
    }

    if (name === 'density') {
      const resolved = parseDensityAttr(newValue);
      if (this._deck) {
        this._deck.setDensity(resolved);
      } else if (this._config && typeof this._config === 'object') {
        if (resolved === undefined) {
          const next = { ...this._config };
          delete next.density;
          this._config = next;
        } else {
          this._config = { ...this._config, density: resolved };
        }
      }
      return;
    }

    if (name === 'dir') {
      const resolved = parseDirAttr(newValue);
      if (this._deck) {
        this._deck.setDir(resolved);
      } else {
        this._lastDir = resolved;
        this._hasDirSnapshot = true;
      }
      return;
    }

    if (name === 'config' && newValue && newValue.trim()) {
      this._config = newValue.trim();
      this._hasSnapshot = false;
      if (this._deck) {
        this._deck.loadConfig(this._config);
      }
      return;
    }

    if (name === 'show-toolbar') {
      const resolved = newValue === null ? true : newValue !== 'false';
      if (this._deck) {
        this._deck.setShowToolbar(resolved);
      }
    }
  }
}

export function registerDeckElement(tagName = 'pallattu-deck'): void {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get(tagName)) {
    customElements.define(tagName, DeckElement);
  }
}

/** @deprecated Use `DeckElement` instead. */
export { DeckElement as PallattuDeckElement };
/** @deprecated Use `registerDeckElement` instead. */
export { registerDeckElement as registerPallattuDeckElement };
/** @deprecated Use `DeckElementAttributes` instead. */
export type PallattuDeckElementAttributes = DeckElementAttributes;

declare global {
  interface HTMLElementTagNameMap {
    'pallattu-deck': DeckElement;
  }
}
