import { FlowEditor, type FlowEditorDocumentSnapshot } from './editor.js';
import type {
  FlowDslSyncError,
  FlowDslSyncState,
  FlowEditorDslAdapter,
  FlowEditorOptions,
} from './editor-model.js';
import type { FlowCoreConfig } from './flow-registry.js';
import type { FlowGraphConfig, FlowLayoutDirection } from './types.js';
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

function hasExplicitGraphInput(opts: Partial<FlowEditorOptions> | undefined): boolean {
  if (!opts) return false;
  return (
    'nodes' in opts ||
    'edges' in opts ||
    'groups' in opts ||
    'initialDsl' in opts ||
    'sequence' in opts ||
    'gitGraph' in opts ||
    'timeline' in opts ||
    'journey' in opts ||
    'packet' in opts ||
    'quadrant' in opts ||
    'timing' in opts ||
    'layoutMode' in opts
  );
}

export class FlowEditorElement extends BaseElement {
  static observedAttributes = [
    'theme',
    'dir',
    'direction',
    'editable',
    'show-palette',
    'show-inspector',
    'show-dsl',
  ];

  private _editor: FlowEditor | null = null;
  private _options: Partial<FlowEditorOptions> | undefined;
  private _dsl: string | undefined;
  private _snapshot: FlowEditorDocumentSnapshot | null = null;

  get editor(): FlowEditor | null {
    return this._editor;
  }

  get options(): Partial<FlowEditorOptions> | undefined {
    return this._options;
  }

  set options(value: Partial<FlowEditorOptions> | undefined) {
    this._options = value;
    if (hasExplicitGraphInput(value)) {
      this._snapshot = null;
    }
    if (this._editor) {
      const defaults = this.getDefaultEditorConfig();
      this._editor.update(this.buildUpdateOptions(defaults.dslAdapter));
    }
  }

  get dsl(): string | undefined {
    return this._editor ? this._editor.getDslText() : this._dsl;
  }

  set dsl(value: string | undefined) {
    this._dsl = value;
    this._snapshot = null;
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
        try {
          const parsed = JSON.parse(jsonText) as unknown;
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('Expected a JSON object matching PallattuFlowEditorOptions.');
          }
          this._options = parsed as Partial<FlowEditorOptions>;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const error = new Error(
            `Invalid <pallattu-flow-editor> JSON script: ${msg}.`
          );
          this.emitCustomEvent('pf-error', { message: error.message, error });
        }
        jsonSlot?.remove();
      } else if (dslText) {
        this._dsl = dslText;
        dslSlot?.remove();
      }
    }

    const defaults = this.getDefaultEditorConfig();
    const resolved = this.buildResolvedOptions(defaults.dslAdapter);
    const snap = this._snapshot;
    if (snap) {
      const cfg = snap.lastValidConfig;
      const explicitDirAttr = this.readAttr('direction')?.trim() as FlowLayoutDirection | undefined;
      resolved.nodes = cfg.nodes;
      resolved.edges = cfg.edges;
      resolved.groups = cfg.groups ?? [];
      if (!(explicitDirAttr && VALID_DIRECTIONS.has(explicitDirAttr)) && cfg.direction) {
        resolved.direction = cfg.direction;
      }
      resolved.layoutMode = cfg.layoutMode;
      resolved.diagramKind = snap.kind;
      resolved.sequence = cfg.sequence;
      resolved.gitGraph = cfg.gitGraph;
      resolved.timeline = cfg.timeline;
      resolved.journey = cfg.journey;
      resolved.packet = cfg.packet;
      resolved.quadrant = cfg.quadrant;
      resolved.timing = cfg.timing;
      resolved.viewport = snap.viewport;
      delete resolved.initialDsl;
    }

    this._editor = new FlowEditor(this, resolved, defaults.coreConfig);
    if (snap && (snap.dslError !== null || snap.dslText !== this._editor.getDslText())) {
      this._editor.restoreDslDraft(snap.dslText, snap.dslError);
    }
  }

  disconnectedCallback(): void {
    if (!this._editor) return;
    this._snapshot = this._editor.captureDocumentSnapshot();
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

  private buildPresentationOptions(): Partial<FlowEditorOptions> {
    const base = this._options ?? {};
    const themeAttr = this.readAttr('theme')?.trim() as FlowTheme | undefined;
    const dirAttr = this.readAttr('dir')?.trim() as FlowTextDirection | undefined;
    const directionAttr = this.readAttr('direction')?.trim() as FlowLayoutDirection | undefined;
    const editable = parseBoolAttr(this.readAttr('editable'));
    const showPalette = parseBoolAttr(this.readAttr('show-palette'));
    const showInspector = parseBoolAttr(this.readAttr('show-inspector'));
    const showDsl = parseBoolAttr(this.readAttr('show-dsl'));

    const resolvedDirection =
      directionAttr && VALID_DIRECTIONS.has(directionAttr)
        ? directionAttr
        : base.direction;

    return {
      theme: themeAttr === 'light' || themeAttr === 'dark' ? themeAttr : (base.theme ?? 'light'),
      dir: dirAttr === 'ltr' || dirAttr === 'rtl' ? dirAttr : (base.dir ?? 'ltr'),
      ...(resolvedDirection ? { direction: resolvedDirection } : {}),
      editable: editable !== undefined ? editable : (base.editable ?? true),
      ...(showPalette !== undefined ? { showPalette } : {}),
      ...(showInspector !== undefined ? { showInspector } : {}),
      ...(showDsl !== undefined ? { showDsl } : {}),
    };
  }

  private buildEventBridges(): Pick<
    FlowEditorOptions,
    'onChange' | 'onSelect' | 'onConnect' | 'onDslChange' | 'onDslError' | 'onDirtyChange' | 'onError'
  > {
    return {
      onChange: (event: FlowChangeEvent) => {
        this._options?.onChange?.(event);
        this.emitCustomEvent('pf-change', event);
      },
      onSelect: (event: FlowSelectionChangeEvent) => {
        this._options?.onSelect?.(event);
        this.emitCustomEvent('pf-select', event);
      },
      onConnect: (event: FlowConnectEvent) => {
        this._options?.onConnect?.(event);
        this.emitCustomEvent('pf-connect', event);
      },
      onDslChange: (state: FlowDslSyncState) => {
        this._options?.onDslChange?.(state);
        this.emitCustomEvent('pfe-dsl-change', state);
      },
      onDslError: (error: FlowDslSyncError | null) => {
        this._options?.onDslError?.(error);
        this.emitCustomEvent('pfe-dsl-error', { error });
      },
      onDirtyChange: (dirty: boolean, snapshot: FlowGraphConfig) => {
        this._options?.onDirtyChange?.(dirty, snapshot);
        this.emitCustomEvent('pf-dirty', { dirty, snapshot });
      },
      onError: (error: Error) => {
        this._options?.onError?.(error);
        this.emitCustomEvent('pf-error', { message: error.message, error });
      },
    };
  }

  private buildUpdateOptions(defaultAdapter?: FlowEditorDslAdapter): Partial<FlowEditorOptions> {
    const base = this._options ?? {};
    const presentation = this.buildPresentationOptions();
    const out: Partial<FlowEditorOptions> = {
      ...base,
      ...presentation,
      dslAdapter: base.dslAdapter ?? defaultAdapter,
      ...this.buildEventBridges(),
    };
    if (!('initialDsl' in base)) {
      delete out.initialDsl;
    }
    return out;
  }

  private buildResolvedOptions(defaultAdapter?: FlowEditorDslAdapter): FlowEditorOptions {
    const base = this._options ?? {};
    const presentation = this.buildPresentationOptions();

    return {
      ...base,
      ...presentation,
      nodes: base.nodes ?? [],
      edges: base.edges ?? [],
      dslAdapter: base.dslAdapter ?? defaultAdapter,
      ...(this._dsl !== undefined && !base.initialDsl ? { initialDsl: this._dsl } : {}),
      ...this.buildEventBridges(),
    };
  }
}

export function registerFlowEditorElement(
  tagName = 'pallattu-flow-editor',
  ElementClass: typeof FlowEditorElement = FlowEditorElement
): void {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get(tagName)) {
    customElements.define(tagName, ElementClass);
  }
}

/** @deprecated Use `FlowEditorElement` instead. */
export { FlowEditorElement as PallattuFlowEditorElement };
/** @deprecated Use `registerFlowEditorElement` instead. */
export { registerFlowEditorElement as registerPallattuFlowEditorElement };

declare global {
  interface HTMLElementTagNameMap {
    'pallattu-flow-editor': FlowEditorElement;
  }
}
