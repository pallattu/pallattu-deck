import { PallattuFlowEditor } from './editor.js';
import type {
  FlowDslSyncError,
  FlowDslSyncState,
  FlowEditorDslAdapter,
  PallattuFlowEditorOptions,
} from './editor-model.js';
import type { FlowCoreConfig } from './flow-registry.js';
import type { FlowLayoutDirection } from './types.js';
import type {
  FlowChangeEvent,
  FlowConnectEvent,
  FlowSelectionChangeEvent,
  FlowTextDirection,
  FlowTheme,
} from './ui-types.js';

const VALID_DIRECTIONS = new Set<FlowLayoutDirection>(['LR', 'RL', 'TB', 'BT']);

const BaseElement: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

function parseBoolAttr(raw: string | null): boolean | undefined {
  if (raw === null) return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === '' || trimmed === 'true' || trimmed === '1') return true;
  if (trimmed === 'false' || trimmed === '0') return false;
  return undefined;
}

export class PallattuFlowEditorElement extends BaseElement {
  static observedAttributes = [
    'theme',
    'dir',
    'direction',
    'editable',
    'show-palette',
    'show-inspector',
    'show-dsl',
  ];

  private _editor: PallattuFlowEditor | null = null;
  private _options: Partial<PallattuFlowEditorOptions> | undefined;
  private _dsl: string | undefined;
  private _snapshot: { nodes: PallattuFlowEditorOptions['nodes']; edges: PallattuFlowEditorOptions['edges']; groups?: PallattuFlowEditorOptions['groups'] } | null = null;

  get editor(): PallattuFlowEditor | null {
    return this._editor;
  }

  get options(): Partial<PallattuFlowEditorOptions> | undefined {
    return this._options;
  }

  set options(value: Partial<PallattuFlowEditorOptions> | undefined) {
    this._options = value;
    this._snapshot = null;
    if (this._editor) {
      this._editor.update(this.buildResolvedOptions());
    }
  }

  get dsl(): string | undefined {
    return this._editor ? this._editor.getDslText() : this._dsl;
  }

  set dsl(value: string | undefined) {
    this._dsl = value;
    if (this._editor && value !== undefined) {
      this._editor.applyDslText(value);
    }
  }

  protected getDefaultEditorConfig(): {
    dslAdapter?: FlowEditorDslAdapter;
    coreConfig?: FlowCoreConfig;
  } {
    return {};
  }

  connectedCallback(): void {
    if (this._editor) return;

    if (typeof this.style !== 'undefined' && this.style && !this.style.display) {
      this.style.display = 'block';
    }

    if (!this._options && !this._dsl && typeof this.querySelector === 'function') {
      const jsonSlot = this.querySelector<HTMLScriptElement>('script[type="application/json"]');
      const dslSlot = this.querySelector<HTMLScriptElement>('script[type="text/plain"]');
      const jsonText = jsonSlot?.textContent?.trim();
      const dslText = dslSlot?.textContent?.trim();
      if (jsonText) {
        this._options = JSON.parse(jsonText) as Partial<PallattuFlowEditorOptions>;
        jsonSlot?.remove();
      } else if (dslText) {
        this._dsl = dslText;
        dslSlot?.remove();
      }
    }

    const defaults = this.getDefaultEditorConfig();
    const resolved = this.buildResolvedOptions(defaults.dslAdapter);
    if (this._snapshot) {
      resolved.nodes = this._snapshot.nodes;
      resolved.edges = this._snapshot.edges;
      resolved.groups = this._snapshot.groups;
      delete resolved.initialDsl;
    }

    this._editor = new PallattuFlowEditor(this, resolved, defaults.coreConfig);
  }

  disconnectedCallback(): void {
    if (!this._editor) return;
    const state = this._editor.getState();
    this._snapshot = {
      nodes: state.nodes,
      edges: state.edges,
      groups: state.groups,
    };
    this._editor.destroy();
    this._editor = null;
  }

  attributeChangedCallback(): void {
    if (this._editor) {
      this._editor.update(this.buildPresentationOptions());
    }
  }

  private readAttr(name: string): string | null {
    return typeof this.getAttribute === 'function' ? this.getAttribute(name) : null;
  }

  private emitCustomEvent<T>(name: string, detail: T): void {
    if (typeof CustomEvent === 'undefined' || typeof this.dispatchEvent !== 'function') return;
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private buildPresentationOptions(): Partial<PallattuFlowEditorOptions> {
    const base = this._options ?? {};
    const themeAttr = this.readAttr('theme')?.trim() as FlowTheme | undefined;
    const dirAttr = this.readAttr('dir')?.trim() as FlowTextDirection | undefined;
    const directionAttr = this.readAttr('direction')?.trim() as FlowLayoutDirection | undefined;
    const editable = parseBoolAttr(this.readAttr('editable'));
    const showPalette = parseBoolAttr(this.readAttr('show-palette'));
    const showInspector = parseBoolAttr(this.readAttr('show-inspector'));
    const showDsl = parseBoolAttr(this.readAttr('show-dsl'));

    return {
      theme: themeAttr === 'light' || themeAttr === 'dark' ? themeAttr : (base.theme ?? 'light'),
      dir: dirAttr === 'ltr' || dirAttr === 'rtl' ? dirAttr : (base.dir ?? 'ltr'),
      direction:
        directionAttr && VALID_DIRECTIONS.has(directionAttr)
          ? directionAttr
          : (base.direction ?? 'LR'),
      editable: editable !== undefined ? editable : (base.editable ?? true),
      ...(showPalette !== undefined ? { showPalette } : {}),
      ...(showInspector !== undefined ? { showInspector } : {}),
      ...(showDsl !== undefined ? { showDsl } : {}),
    };
  }

  private buildResolvedOptions(defaultAdapter?: FlowEditorDslAdapter): PallattuFlowEditorOptions {
    const base = this._options ?? {};
    const presentation = this.buildPresentationOptions();
    const userOnChange = base.onChange;
    const userOnSelect = base.onSelect;
    const userOnConnect = base.onConnect;
    const userOnDslChange = base.onDslChange;
    const userOnDslError = base.onDslError;

    return {
      ...base,
      ...presentation,
      nodes: base.nodes ?? [],
      edges: base.edges ?? [],
      dslAdapter: base.dslAdapter ?? defaultAdapter,
      ...(this._dsl !== undefined && !base.initialDsl ? { initialDsl: this._dsl } : {}),
      onChange: (event: FlowChangeEvent) => {
        userOnChange?.(event);
        this.emitCustomEvent('pf-change', event);
      },
      onSelect: (event: FlowSelectionChangeEvent) => {
        userOnSelect?.(event);
        this.emitCustomEvent('pf-select', event);
      },
      onConnect: (event: FlowConnectEvent) => {
        userOnConnect?.(event);
        this.emitCustomEvent('pf-connect', event);
      },
      onDslChange: (state: FlowDslSyncState) => {
        userOnDslChange?.(state);
        this.emitCustomEvent('pfe-dsl-change', state);
      },
      onDslError: (error: FlowDslSyncError | null) => {
        userOnDslError?.(error);
        this.emitCustomEvent('pfe-dsl-error', { error });
      },
    };
  }
}

export function registerPallattuFlowEditorElement(
  tagName = 'pallattu-flow-editor',
  ElementClass: typeof PallattuFlowEditorElement = PallattuFlowEditorElement
): void {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get(tagName)) {
    customElements.define(tagName, ElementClass);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'pallattu-flow-editor': PallattuFlowEditorElement;
  }
}
