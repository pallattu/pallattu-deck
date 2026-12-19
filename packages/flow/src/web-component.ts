import { Flow } from './flow.js';
import type {
  FlowEdge,
  FlowGitGraph,
  FlowGraphConfig,
  FlowGroup,
  FlowJourneyDiagram,
  FlowLayoutDirection,
  FlowLayoutMode,
  FlowNode,
  FlowPacketDiagram,
  FlowQuadrantDiagram,
  FlowSequenceDiagram,
  FlowTimelineDiagram,
  FlowTimingDiagram,
} from './types.js';
import type {
  FlowChangeEvent,
  FlowConnectEvent,
  FlowSelectionChangeEvent,
  FlowTextDirection,
  FlowTheme,
  FlowViewport,
  FlowOptions,
} from './ui-types.js';

export interface FlowElementAttributes {
  theme?: FlowTheme;
  dir?: FlowTextDirection;
  direction?: FlowLayoutDirection;
  editable?: boolean | string;
  'snap-to-grid'?: boolean | string;
  'show-grid'?: boolean | string;
  'show-minimap'?: boolean | string;
  'show-toolbar'?: boolean | string;
  'show-fullscreen'?: boolean | string;
  options?: string;
}

interface FlowReconnectSnapshot {
  nodes: FlowNode[];
  edges: FlowEdge[];
  groups: FlowGroup[];
  direction?: FlowLayoutDirection;
  layoutMode?: FlowLayoutMode;
  diagramKind?: string;
  sequence?: FlowSequenceDiagram;
  gitGraph?: FlowGitGraph;
  timeline?: FlowTimelineDiagram;
  journey?: FlowJourneyDiagram;
  packet?: FlowPacketDiagram;
  quadrant?: FlowQuadrantDiagram;
  timing?: FlowTimingDiagram;
  viewport: FlowViewport;
  selectedNodeIds: string[];
  selectedEdgeIds: string[];
}

const VALID_DIRECTIONS = new Set<FlowLayoutDirection>(['LR', 'RL', 'TB', 'BT']);

const BaseElement: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

function parseJsonOptions(raw: string): Partial<FlowOptions> {
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('<pallattu-flow> options JSON must be an object.');
  }
  return parsed as Partial<FlowOptions>;
}

function parseBoolAttr(raw: string | null): boolean | undefined {
  if (raw === null) return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === '' || trimmed === 'true' || trimmed === '1') return true;
  if (trimmed === 'false' || trimmed === '0') return false;
  return undefined;
}

export class FlowElement extends BaseElement {
  static observedAttributes = [
    'theme',
    'dir',
    'direction',
    'editable',
    'snap-to-grid',
    'show-grid',
    'show-minimap',
    'show-toolbar',
    'show-fullscreen',
    'options',
  ];

  private _flow: Flow | null = null;
  private _options: Partial<FlowOptions> | undefined;
  private _nodes: FlowNode[] | undefined;
  private _edges: FlowEdge[] | undefined;
  private _groups: FlowGroup[] | undefined;
  private _snapshot: FlowReconnectSnapshot | null = null;
  private _lastFailedOptionsRaw: string | null = null;

  get flow(): Flow | null {
    return this._flow;
  }

  get options(): Partial<FlowOptions> | undefined {
    return this._options;
  }

  set options(value: Partial<FlowOptions> | string | undefined) {
    if (typeof value === 'string') {
      const parsed = this.tryParseJsonOptions(value);
      if (!parsed) return;
      this._options = parsed;
    } else {
      this._options = value;
    }
    this._snapshot = null;
    if (this._flow) {
      this._flow.update(this.buildResolvedOptions());
    }
  }

  get nodes(): FlowNode[] | undefined {
    return this._nodes ?? this._options?.nodes;
  }

  set nodes(value: FlowNode[] | undefined) {
    this._nodes = value;
    this._snapshot = null;
    if (this._flow) {
      this._flow.update(this.buildResolvedOptions());
    }
  }

  get edges(): FlowEdge[] | undefined {
    return this._edges ?? this._options?.edges;
  }

  set edges(value: FlowEdge[] | undefined) {
    this._edges = value;
    this._snapshot = null;
    if (this._flow) {
      this._flow.update(this.buildResolvedOptions());
    }
  }

  get groups(): FlowGroup[] | undefined {
    return this._groups ?? this._options?.groups;
  }

  set groups(value: FlowGroup[] | undefined) {
    this._groups = value;
    if (this._flow) {
      this._flow.update(this.buildResolvedOptions());
    }
  }

  connectedCallback(): void {
    if (this._flow) return;

    if (typeof this.style !== 'undefined' && this.style && !this.style.display) {
      this.style.display = 'block';
    }

    if (!this._options && !this._snapshot) {
      const optionsAttr = this.readAttr('options')?.trim();
      if (optionsAttr) {
        const parsed = this.tryParseJsonOptions(optionsAttr, true);
        if (parsed) {
          this._options = parsed;
        }
      } else if (typeof this.querySelector === 'function') {
        const scriptSlot = this.querySelector<HTMLScriptElement>(
          'script[type="application/json"]'
        );
        const slotJson = scriptSlot?.textContent?.trim();
        if (slotJson) {
          const parsed = this.tryParseJsonOptions(slotJson, false);
          if (parsed) {
            this._options = parsed;
          }
          scriptSlot?.remove();
        }
      }
    }

    const resolved = this.buildResolvedOptions();
    if (this._snapshot) {
      resolved.nodes = this._snapshot.nodes;
      resolved.edges = this._snapshot.edges;
      resolved.groups = this._snapshot.groups;
      if (this._snapshot.direction) resolved.direction = this._snapshot.direction;
      if (this._snapshot.layoutMode) resolved.layoutMode = this._snapshot.layoutMode;
      if (this._snapshot.diagramKind) resolved.diagramKind = this._snapshot.diagramKind;
      if (this._snapshot.sequence) resolved.sequence = this._snapshot.sequence;
      if (this._snapshot.gitGraph) resolved.gitGraph = this._snapshot.gitGraph;
      if (this._snapshot.timeline) resolved.timeline = this._snapshot.timeline;
      if (this._snapshot.journey) resolved.journey = this._snapshot.journey;
      if (this._snapshot.packet) resolved.packet = this._snapshot.packet;
      if (this._snapshot.quadrant) resolved.quadrant = this._snapshot.quadrant;
      if (this._snapshot.timing) resolved.timing = this._snapshot.timing;
      resolved.viewport = this._snapshot.viewport;
    }

    this._flow = new Flow(this, resolved);
    if (this._snapshot) {
      if (this._snapshot.selectedNodeIds.length > 0) {
        this._flow.selectNodes(this._snapshot.selectedNodeIds);
      } else if (this._snapshot.selectedEdgeIds.length > 0) {
        this._flow.selectEdges(this._snapshot.selectedEdgeIds);
      }
    }
  }

  disconnectedCallback(): void {
    if (!this._flow) return;
    const state = this._flow.getState();
    this._snapshot = {
      nodes: state.nodes,
      edges: state.edges,
      groups: state.groups,
      direction: state.direction,
      layoutMode: state.layoutMode,
      diagramKind: state.diagramKind,
      sequence: state.sequence,
      gitGraph: state.gitGraph,
      timeline: state.timeline,
      journey: state.journey,
      packet: state.packet,
      quadrant: state.quadrant,
      timing: state.timing,
      viewport: state.viewport,
      selectedNodeIds: state.selectedNodeIds,
      selectedEdgeIds: state.selectedEdgeIds,
    };
    this._flow.destroy();
    this._flow = null;
  }

  attributeChangedCallback(
    name: string,
    _oldValue: string | null,
    newValue: string | null
  ): void {
    if (name === 'options') {
      if (newValue && newValue.trim()) {
        const parsed = this.tryParseJsonOptions(newValue.trim());
        if (!parsed) return;
        this._options = parsed;
      } else {
        this._options = undefined;
      }
      this._snapshot = null;
      if (this._flow) {
        this._flow.update(this.buildResolvedOptions());
      }
      return;
    }
    if (this._flow) {
      this._flow.update(this.buildPresentationOptions());
    }
  }

  private tryParseJsonOptions(
    raw: string,
    skipDuplicateFailure = false
  ): Partial<FlowOptions> | null {
    try {
      const parsed = parseJsonOptions(raw);
      this._lastFailedOptionsRaw = null;
      return parsed;
    } catch (err) {
      if (skipDuplicateFailure && this._lastFailedOptionsRaw === raw) {
        return null;
      }
      this._lastFailedOptionsRaw = raw;
      const msg = err instanceof Error ? err.message : String(err);
      const actionErr = new Error(
        `Invalid <pallattu-flow> options JSON: ${msg}. Provide a valid JSON object matching PallattuFlowOptions.`
      );
      this.reportElementError(actionErr);
      return null;
    }
  }

  private reportElementError(error: Error): void {
    this._options?.onError?.(error);
    this.emitCustomEvent('pf-error', { message: error.message, error });
  }

  private emitCustomEvent<T>(name: string, detail: T): void {
    if (typeof CustomEvent === 'undefined' || typeof this.dispatchEvent !== 'function') return;
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private readAttr(name: string): string | null {
    return typeof this.getAttribute === 'function' ? this.getAttribute(name) : null;
  }

  private buildPresentationOptions(): Partial<FlowOptions> {
    const base = this._options ?? {};
    const themeAttr = this.readAttr('theme')?.trim();
    const dirAttr = this.readAttr('dir')?.trim();
    const directionAttr = this.readAttr('direction')?.trim() as FlowLayoutDirection | undefined;
    const editable = parseBoolAttr(this.readAttr('editable'));
    const snapToGrid = parseBoolAttr(this.readAttr('snap-to-grid'));
    const showGrid = parseBoolAttr(this.readAttr('show-grid'));
    const showMinimap = parseBoolAttr(this.readAttr('show-minimap'));
    const showToolbar = parseBoolAttr(this.readAttr('show-toolbar'));
    const showFullscreen = parseBoolAttr(this.readAttr('show-fullscreen'));

    return {
      theme: themeAttr === 'light' || themeAttr === 'dark' ? themeAttr : (base.theme ?? 'light'),
      dir: dirAttr === 'ltr' || dirAttr === 'rtl' ? dirAttr : (base.dir ?? 'ltr'),
      direction:
        directionAttr && VALID_DIRECTIONS.has(directionAttr)
          ? directionAttr
          : (base.direction ?? 'LR'),
      editable: editable !== undefined ? editable : (base.editable ?? true),
      snapToGrid: snapToGrid !== undefined ? snapToGrid : (base.snapToGrid ?? true),
      showGrid: showGrid !== undefined ? showGrid : (base.showGrid ?? true),
      showMinimap: showMinimap !== undefined ? showMinimap : (base.showMinimap ?? true),
      showToolbar: showToolbar !== undefined ? showToolbar : (base.showToolbar ?? true),
      showFullscreen: showFullscreen !== undefined ? showFullscreen : (base.showFullscreen ?? true),
    };
  }

  private buildResolvedOptions(): FlowOptions {
    const base = this._options ?? {};
    const presentation = this.buildPresentationOptions();

    const userOnChange = base.onChange;
    const userOnSelect = base.onSelect;
    const userOnConnect = base.onConnect;
    const userOnViewportChange = base.onViewportChange;
    const userOnFullscreenChange = base.onFullscreenChange;
    const userOnDirtyChange = base.onDirtyChange;
    const userOnError = base.onError;

    return {
      ...base,
      ...presentation,
      nodes: this._nodes ?? base.nodes ?? [],
      edges: this._edges ?? base.edges ?? [],
      groups: this._groups ?? base.groups,
      sequence: base.sequence,
      gitGraph: base.gitGraph,
      timeline: base.timeline,
      journey: base.journey,
      packet: base.packet,
      quadrant: base.quadrant,
      timing: base.timing,
      layoutMode: base.layoutMode,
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
      onViewportChange: (viewport: FlowViewport) => {
        userOnViewportChange?.(viewport);
        this.emitCustomEvent('pf-viewport', { viewport });
      },
      onFullscreenChange: (fullscreen: boolean) => {
        userOnFullscreenChange?.(fullscreen);
        this.emitCustomEvent('pf-fullscreen', { fullscreen });
      },
      onDirtyChange: (dirty: boolean, snapshot: FlowGraphConfig) => {
        userOnDirtyChange?.(dirty, snapshot);
        this.emitCustomEvent('pf-dirty', { dirty, snapshot });
      },
      onError: (error: Error) => {
        userOnError?.(error);
        this.emitCustomEvent('pf-error', { message: error.message, error });
      },
    };
  }
}

export function registerFlowElement(tagName = 'pallattu-flow'): void {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get(tagName)) {
    customElements.define(tagName, FlowElement);
  }
}

/** @deprecated Use `FlowElement` instead. */
export { FlowElement as PallattuFlowElement };
/** @deprecated Use `registerFlowElement` instead. */
export { registerFlowElement as registerPallattuFlowElement };
/** @deprecated Use `FlowElementAttributes` instead. */
export type PallattuFlowElementAttributes = FlowElementAttributes;

declare global {
  interface HTMLElementTagNameMap {
    'pallattu-flow': FlowElement;
  }
}
