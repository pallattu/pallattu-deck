import type { FlowDiagramKind } from './dsl-parser.js';
import { createFlowEditorDslPane, type FlowEditorDslPaneHandle } from './editor-dsl-pane.js';
import { createFlowEditorInspector, type FlowEditorInspectorHandle } from './editor-inspector.js';
import {
  DEFAULT_FLOW_PALETTE_ITEMS,
  createNodeFromPaletteItem,
  defaultFlowEditorMessages,
  extractDslError,
  mergeParsedDslWithVisualState,
  type FlowDslSyncError,
  type FlowDslSyncState,
  type FlowEditorDslAdapter,
  type FlowEditorMessages,
  type FlowPaletteItem,
  type PallattuFlowEditorOptions,
} from './editor-model.js';
import { createFlowEditorPalette, type FlowEditorPaletteHandle } from './editor-palette.js';
import { ensureFlowEditorStyles } from './editor-styles.js';
import { PallattuFlowCore } from './flow-core.js';
import { hasSpecialDiagram, type FlowCoreConfig } from './flow-registry.js';
import { cloneFlowConfig } from './serialize.js';
import type {
  FlowAutoLayoutOptions,
  FlowEdge,
  FlowGraphConfig,
  FlowNode,
  FlowPoint,
} from './types.js';
import { ensureFlowStyles } from './ui-styles.js';
import type { FlowViewport, PallattuFlowState } from './ui-types.js';

export interface FlowEditorDocumentSnapshot {
  lastValidConfig: FlowGraphConfig;
  kind: FlowDiagramKind;
  dslText: string;
  dslError: FlowDslSyncError | null;
  viewport: FlowViewport;
}

export class PallattuFlowEditor {
  private readonly container: HTMLElement;
  private readonly config: FlowCoreConfig | undefined;
  private options: PallattuFlowEditorOptions;
  private readonly root: HTMLElement;
  private readonly body: HTMLElement;
  private readonly canvasHost: HTMLElement;
  private readonly liveRegion: HTMLElement;

  private readonly flow: PallattuFlowCore;
  private readonly palette: FlowEditorPaletteHandle;
  private readonly inspector: FlowEditorInspectorHandle;
  private readonly dslPane: FlowEditorDslPaneHandle | null = null;

  private undoBtn: HTMLButtonElement | null = null;
  private redoBtn: HTMLButtonElement | null = null;
  private paletteToggleBtn: HTMLButtonElement | null = null;
  private inspectorToggleBtn: HTMLButtonElement | null = null;
  private dslToggleBtn: HTMLButtonElement | null = null;

  private showPalette: boolean;
  private showInspector: boolean;
  private showDsl: boolean;
  private activeDslKind: FlowDiagramKind = 'flow';
  private lastValidConfig: FlowGraphConfig;
  private lastDslText = '';
  private lastDslError: FlowDslSyncError | null = null;
  private suppressCanvasToDsl = false;
  private destroyed = false;

  private readonly onRootKeyDown = (e: KeyboardEvent): void => {
    if (this.destroyed || e.defaultPrevented) return;
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName?.toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        this.undo();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        this.redo();
      }
    }
  };

  constructor(
    container: HTMLElement,
    options: PallattuFlowEditorOptions = { nodes: [], edges: [] },
    config?: FlowCoreConfig
  ) {
    if (typeof document === 'undefined') {
      throw new Error('PallattuFlowEditor requires a browser DOM environment.');
    }
    this.container = container;
    this.config = config;
    this.options = { ...options };
    this.showPalette = options.showPalette ?? true;
    this.showInspector = options.showInspector ?? true;
    this.showDsl = options.showDsl ?? Boolean(options.dslAdapter);

    const doc = container.ownerDocument;
    const rootNode = container.getRootNode?.();
    const styleTarget =
      typeof ShadowRoot !== 'undefined' && rootNode instanceof ShadowRoot ? rootNode : doc;
    ensureFlowStyles(styleTarget);
    ensureFlowEditorStyles(styleTarget);

    let initialNodes = options.nodes ?? [];
    let initialEdges = options.edges ?? [];
    let initialGroups = options.groups ?? [];
    let initialDirection = options.direction;
    let initialLayoutMode = options.layoutMode;
    let initialSequence = options.sequence;
    let initialGitGraph = options.gitGraph;
    let initialTimeline = options.timeline;
    let initialJourney = options.journey;
    let initialPacket = options.packet;
    let initialQuadrant = options.quadrant;
    let initialTiming = options.timing;
    let initialDiagramKind = options.diagramKind;
    let initialError: FlowDslSyncError | null = null;

    if (options.initialDsl !== undefined && options.dslAdapter) {
      try {
        const parsed = options.dslAdapter.parse(options.initialDsl, {
          autoLayout: initialNodes.length === 0,
          defaultDirection: options.direction,
          defaultRouting: options.defaultRouting,
        });
        this.activeDslKind = parsed.kind;
        initialDiagramKind = parsed.kind;
        initialNodes = parsed.config.nodes;
        initialEdges = parsed.config.edges;
        initialGroups = parsed.config.groups ?? [];
        initialDirection = parsed.config.direction ?? initialDirection;
        initialLayoutMode = parsed.config.layoutMode ?? initialLayoutMode;
        initialSequence = parsed.config.sequence;
        initialGitGraph = parsed.config.gitGraph;
        initialTimeline = parsed.config.timeline;
        initialJourney = parsed.config.journey;
        initialPacket = parsed.config.packet;
        initialQuadrant = parsed.config.quadrant;
        initialTiming = parsed.config.timing;
        this.lastDslText = options.initialDsl;
      } catch (err) {
        initialError = extractDslError(err);
        this.lastDslText = options.initialDsl;
      }
    } else if (initialDiagramKind) {
      this.activeDslKind = initialDiagramKind as FlowDiagramKind;
    } else {
      this.activeDslKind = this.inferKindFromFields({
        layoutMode: initialLayoutMode,
        sequence: initialSequence,
        gitGraph: initialGitGraph,
        timeline: initialTimeline,
        journey: initialJourney,
        packet: initialPacket,
        quadrant: initialQuadrant,
        timing: initialTiming,
      });
    }

    if (initialDirection) {
      this.options = { ...this.options, direction: initialDirection };
    }

    this.lastValidConfig = {
      schemaVersion: 1,
      direction: initialDirection ?? 'LR',
      nodes: initialNodes,
      edges: initialEdges,
      groups: initialGroups,
      ...(initialLayoutMode ? { layoutMode: initialLayoutMode } : {}),
      ...(initialSequence ? { sequence: initialSequence } : {}),
      ...(initialGitGraph ? { gitGraph: initialGitGraph } : {}),
      ...(initialTimeline ? { timeline: initialTimeline } : {}),
      ...(initialJourney ? { journey: initialJourney } : {}),
      ...(initialPacket ? { packet: initialPacket } : {}),
      ...(initialQuadrant ? { quadrant: initialQuadrant } : {}),
      ...(initialTiming ? { timing: initialTiming } : {}),
    };

    const msgs = this.getEditorMessages();
    this.root = doc.createElement('div');
    this.root.className = 'pfe-root';
    this.root.setAttribute('role', 'region');
    this.root.setAttribute('aria-label', msgs.editorLabel);
    this.root.setAttribute('data-theme', options.theme ?? 'light');
    this.root.setAttribute('dir', options.dir ?? 'ltr');
    this.root.addEventListener('keydown', this.onRootKeyDown);

    if (options.showEditorToolbar !== false) {
      this.root.appendChild(this.buildTopbar(doc));
    }

    this.body = doc.createElement('div');
    this.body.className = 'pfe-body';

    this.palette = createFlowEditorPalette(doc, {
      getItems: () => this.options.paletteItems ?? DEFAULT_FLOW_PALETTE_ITEMS,
      getMessages: () => this.getEditorMessages(),
      getDisabled: () => !this.isEditable() || this.isSpecializedDiagram(),
      getDisabledReason: () =>
        this.isSpecializedDiagram()
          ? this.getEditorMessages().paletteDisabledSpecialized.replace('{kind}', this.activeDslKind)
          : null,
      onInsertItem: (item) => {
        this.insertPaletteItem(item);
      },
    });

    const center = doc.createElement('div');
    center.className = 'pfe-center';

    this.canvasHost = doc.createElement('div');
    this.canvasHost.className = 'pfe-canvas-host';
    this.canvasHost.setAttribute('data-pfe-canvas-host', 'true');
    this.attachCanvasDropHandlers();
    center.appendChild(this.canvasHost);

    this.flow = new PallattuFlowCore(
      this.canvasHost,
      {
        ...options,
        nodes: initialNodes,
        edges: initialEdges,
        groups: initialGroups,
        direction: initialDirection ?? options.direction,
        layoutMode: initialLayoutMode,
        diagramKind: this.activeDslKind,
        sequence: initialSequence,
        gitGraph: initialGitGraph,
        timeline: initialTimeline,
        journey: initialJourney,
        packet: initialPacket,
        quadrant: initialQuadrant,
        timing: initialTiming,
        showToolbar: options.showToolbar ?? (options.showEditorToolbar === false),
        onChange: (ev) => {
          this.handleCanvasChange();
          this.options.onChange?.(ev);
        },
        onSelect: (ev) => {
          this.inspector.refresh();
          this.options.onSelect?.(ev);
        },
        onConnect: (ev) => {
          this.options.onConnect?.(ev);
        },
        onViewportChange: (vp) => {
          this.options.onViewportChange?.(vp);
        },
        onFullscreenChange: (fs) => {
          this.options.onFullscreenChange?.(fs);
        },
        onError: (err) => {
          this.options.onError?.(err);
        },
      },
      config
    );

    if (options.dslAdapter) {
      if (!this.lastDslText) {
        this.lastDslText = this.serializeCurrentGraph(options.dslAdapter);
      }
      this.dslPane = createFlowEditorDslPane(doc, {
        initialText: this.lastDslText,
        debounceMs: options.dslSyncDebounceMs ?? 160,
        getEditable: () => this.isEditable(),
        getMessages: () => this.getEditorMessages(),
        onApplyDsl: (text) => {
          this.applyDslText(text);
        },
        onResetValid: () => {
          this.resetDslToLastValid();
        },
      });
      if (initialError) {
        this.lastDslError = initialError;
        this.dslPane.setError(initialError);
        options.onDslError?.(initialError);
      }
      center.appendChild(this.dslPane.element);
    }

    this.inspector = createFlowEditorInspector(doc, {
      getState: () => this.flow.getState(),
      getDirection: () => this.options.direction ?? 'LR',
      getSnapToGrid: () => this.options.snapToGrid ?? true,
      getEditable: () => this.isEditable(),
      getMessages: () => this.getEditorMessages(),
      onUpdateNode: (nodeId, patch, recordHistory) => {
        this.flow.updateNode(nodeId, patch, { recordHistory });
      },
      onUpdateEdge: (edgeId, patch, recordHistory) => {
        this.flow.updateEdge(edgeId, patch, { recordHistory });
      },
      onDeleteSelection: () => {
        this.flow.deleteSelection();
      },
      onSetDirection: (direction) => {
        this.options = { ...this.options, direction };
        this.flow.applyGraphSnapshot(
          { direction, diagramKind: this.activeDslKind },
          { recordHistory: true, action: 'edit', preserveSelection: true }
        );
        this.inspector.refresh();
      },
      onSetSnapToGrid: (snapToGrid) => {
        this.options = { ...this.options, snapToGrid };
        this.flow.update({ snapToGrid });
        this.inspector.refresh();
      },
      onAutoLayout: () => {
        this.autoLayout();
      },
    });

    this.body.append(this.palette.element, center, this.inspector.element);

    this.liveRegion = doc.createElement('div');
    this.liveRegion.className = 'pfe-sr-only';
    this.liveRegion.setAttribute('aria-live', 'polite');
    this.liveRegion.setAttribute('data-pfe-live', 'true');

    this.root.append(this.body, this.liveRegion);
    this.container.replaceChildren(this.root);

    this.palette.refresh();
    this.syncPanelVisibility();
    this.syncToolbarState();
    this.updateLastValidSnapshot();
  }

  private inferKindFromFields(fields: {
    layoutMode?: FlowGraphConfig['layoutMode'];
    sequence?: FlowGraphConfig['sequence'];
    gitGraph?: FlowGraphConfig['gitGraph'];
    timeline?: FlowGraphConfig['timeline'];
    journey?: FlowGraphConfig['journey'];
    packet?: FlowGraphConfig['packet'];
    quadrant?: FlowGraphConfig['quadrant'];
    timing?: FlowGraphConfig['timing'];
  }): FlowDiagramKind {
    if (fields.sequence) return 'sequence';
    if (fields.gitGraph) return 'gitgraph';
    if (fields.timeline) return 'timeline';
    if (fields.journey) return 'journey';
    if (fields.packet) return 'packet';
    if (fields.quadrant) return 'quadrant';
    if (fields.timing) return 'timing';
    if (fields.layoutMode === 'swimlane') return 'swimlane';
    return 'flow';
  }

  private isSpecializedDiagram(): boolean {
    if (!this.flow) return false;
    return hasSpecialDiagram(this.flow.getState());
  }

  private hasUnsavedDslDraft(): boolean {
    return this.lastDslError !== null || Boolean(this.dslPane?.hasPendingEdit());
  }

  private getEditorMessages(): FlowEditorMessages {
    return { ...defaultFlowEditorMessages, ...(this.options.editorMessages ?? {}) };
  }

  private isEditable(): boolean {
    return this.options.editable ?? true;
  }

  private announce(message: string): void {
    if (!this.destroyed) {
      this.liveRegion.textContent = message;
    }
  }

  private buildTopbar(doc: Document): HTMLElement {
    const msgs = this.getEditorMessages();
    const topbar = doc.createElement('div');
    topbar.className = 'pfe-topbar';
    topbar.setAttribute('role', 'toolbar');
    topbar.setAttribute('aria-label', msgs.editorLabel);

    const leftGroup = doc.createElement('div');
    leftGroup.className = 'pfe-toolbar-group';

    const makeActionBtn = (action: string, label: string, onClick: () => void): HTMLButtonElement => {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'pfe-btn';
      btn.setAttribute('data-pfe-action', action);
      btn.textContent = label;
      btn.addEventListener('click', onClick);
      return btn;
    };

    this.undoBtn = makeActionBtn('undo', msgs.undo, () => {
      this.undo();
    });
    this.redoBtn = makeActionBtn('redo', msgs.redo, () => {
      this.redo();
    });
    const autoLayoutBtn = makeActionBtn('auto-layout', msgs.autoLayout, () => {
      this.autoLayout();
    });
    const fitViewBtn = makeActionBtn('fit-view', msgs.fitView, () => {
      this.fitView();
    });
    const exportSvgBtn = makeActionBtn('export-svg', msgs.exportSvg, () => {
      this.downloadSvg();
    });
    exportSvgBtn.classList.add('pfe-btn-primary');

    leftGroup.append(this.undoBtn, this.redoBtn, autoLayoutBtn, fitViewBtn, exportSvgBtn);

    const rightGroup = doc.createElement('div');
    rightGroup.className = 'pfe-toolbar-group';

    const makeToggleBtn = (
      panel: 'palette' | 'inspector' | 'dsl',
      label: string,
      pressed: boolean,
      onClick: () => void
    ): HTMLButtonElement => {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'pfe-btn';
      btn.setAttribute('data-pfe-toggle', panel);
      btn.setAttribute('aria-pressed', pressed ? 'true' : 'false');
      btn.textContent = label;
      btn.addEventListener('click', onClick);
      return btn;
    };

    this.paletteToggleBtn = makeToggleBtn('palette', msgs.togglePalette, this.showPalette, () => {
      this.setPanelVisibility({ palette: !this.showPalette });
    });
    this.inspectorToggleBtn = makeToggleBtn(
      'inspector',
      msgs.toggleInspector,
      this.showInspector,
      () => {
        this.setPanelVisibility({ inspector: !this.showInspector });
      }
    );
    rightGroup.append(this.paletteToggleBtn, this.inspectorToggleBtn);

    if (this.options.dslAdapter) {
      this.dslToggleBtn = makeToggleBtn('dsl', msgs.toggleDsl, this.showDsl, () => {
        this.setPanelVisibility({ dsl: !this.showDsl });
      });
      rightGroup.append(this.dslToggleBtn);
    }

    topbar.append(leftGroup, rightGroup);
    return topbar;
  }

  private attachCanvasDropHandlers(): void {
    this.canvasHost.addEventListener('dragover', (e) => {
      if (!this.isEditable() || this.isSpecializedDiagram()) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
      this.canvasHost.setAttribute('data-drop-active', 'true');
    });

    this.canvasHost.addEventListener('dragleave', (e) => {
      const related = e.relatedTarget as Node | null;
      if (!related || !this.canvasHost.contains(related)) {
        this.canvasHost.removeAttribute('data-drop-active');
      }
    });

    this.canvasHost.addEventListener('drop', (e) => {
      this.canvasHost.removeAttribute('data-drop-active');
      if (!this.isEditable() || this.isSpecializedDiagram()) return;
      const itemId =
        e.dataTransfer?.getData('application/x-pallattu-flow-palette') ||
        e.dataTransfer?.getData('text/plain');
      if (!itemId) return;
      const items = this.options.paletteItems ?? DEFAULT_FLOW_PALETTE_ITEMS;
      const item = items.find((it) => it.id === itemId);
      if (!item) return;
      e.preventDefault();
      const worldPoint = this.flow.clientToWorld(e.clientX, e.clientY, this.options.snapToGrid ?? true);
      this.insertPaletteItem(item, worldPoint);
    });
  }

  private serializeCurrentGraph(adapter: FlowEditorDslAdapter): string {
    const state = this.flow.getState();
    const cfg: FlowGraphConfig = {
      schemaVersion: 1,
      direction: this.options.direction ?? 'LR',
      nodes: state.nodes,
      edges: state.edges,
      groups: state.groups,
      ...(state.layoutMode ? { layoutMode: state.layoutMode } : {}),
      ...(state.sequence ? { sequence: state.sequence } : {}),
      ...(state.gitGraph ? { gitGraph: state.gitGraph } : {}),
      ...(state.timeline ? { timeline: state.timeline } : {}),
      ...(state.journey ? { journey: state.journey } : {}),
      ...(state.packet ? { packet: state.packet } : {}),
      ...(state.quadrant ? { quadrant: state.quadrant } : {}),
      ...(state.timing ? { timing: state.timing } : {}),
    };
    return adapter.serialize(cfg, { kind: this.activeDslKind });
  }

  private updateLastValidSnapshot(): void {
    const state = this.flow.getState();
    this.lastValidConfig = {
      schemaVersion: 1,
      direction: this.options.direction ?? 'LR',
      nodes: state.nodes,
      edges: state.edges,
      groups: state.groups,
      ...(state.layoutMode ? { layoutMode: state.layoutMode } : {}),
      ...(state.sequence ? { sequence: state.sequence } : {}),
      ...(state.gitGraph ? { gitGraph: state.gitGraph } : {}),
      ...(state.timeline ? { timeline: state.timeline } : {}),
      ...(state.journey ? { journey: state.journey } : {}),
      ...(state.packet ? { packet: state.packet } : {}),
      ...(state.quadrant ? { quadrant: state.quadrant } : {}),
      ...(state.timing ? { timing: state.timing } : {}),
    };
  }

  private syncCanvasToDsl(force = false): void {
    this.updateLastValidSnapshot();
    const adapter = this.options.dslAdapter;
    if (!adapter || !this.dslPane) return;
    if (!force && this.hasUnsavedDslDraft()) {
      return;
    }

    const nextText = this.serializeCurrentGraph(adapter);
    this.lastDslText = nextText;
    this.lastDslError = null;
    this.dslPane.setText(nextText);
    this.dslPane.setError(null);
    this.options.onDslError?.(null);
    this.options.onDslChange?.(this.getDslState());
  }

  private handleCanvasChange(): void {
    const state = this.flow.getState();
    this.options = { ...this.options, direction: state.direction };
    this.activeDslKind = (state.diagramKind as FlowDiagramKind | undefined) ?? this.inferKindFromFields(state);
    this.syncToolbarState();
    this.palette.refresh();
    this.inspector.refresh();
    if (!this.suppressCanvasToDsl) {
      this.syncCanvasToDsl(false);
    }
  }

  private syncToolbarState(): void {
    const state = this.flow.getState();
    const editable = this.isEditable();
    if (this.undoBtn) {
      this.undoBtn.disabled = !editable || !state.canUndo;
    }
    if (this.redoBtn) {
      this.redoBtn.disabled = !editable || !state.canRedo;
    }
  }

  private syncPanelVisibility(): void {
    this.palette.element.hidden = !this.showPalette;
    this.inspector.element.hidden = !this.showInspector;
    if (this.dslPane) {
      this.dslPane.element.hidden = !this.showDsl;
    }
    this.body.setAttribute('data-has-palette', this.showPalette ? 'true' : 'false');
    this.body.setAttribute('data-has-inspector', this.showInspector ? 'true' : 'false');
    this.paletteToggleBtn?.setAttribute('aria-pressed', this.showPalette ? 'true' : 'false');
    this.inspectorToggleBtn?.setAttribute('aria-pressed', this.showInspector ? 'true' : 'false');
    this.dslToggleBtn?.setAttribute('aria-pressed', this.showDsl ? 'true' : 'false');
  }

  setPanelVisibility(panels: { palette?: boolean; inspector?: boolean; dsl?: boolean }): void {
    if (this.destroyed) return;
    if (panels.palette !== undefined) this.showPalette = panels.palette;
    if (panels.inspector !== undefined) this.showInspector = panels.inspector;
    if (panels.dsl !== undefined) this.showDsl = panels.dsl;
    this.syncPanelVisibility();
  }

  insertPaletteItem(itemOrId: FlowPaletteItem | string, worldPosition?: FlowPoint): FlowNode | null {
    if (this.destroyed || !this.isEditable() || this.isSpecializedDiagram()) return null;
    const items = this.options.paletteItems ?? DEFAULT_FLOW_PALETTE_ITEMS;
    const item = typeof itemOrId === 'string' ? items.find((it) => it.id === itemOrId) : itemOrId;
    if (!item) return null;

    const state = this.flow.getState();
    const targetPos = worldPosition ?? this.flow.getViewportCenterWorld(this.options.snapToGrid ?? true);
    const nodeDraft = createNodeFromPaletteItem(
      item,
      state.nodes,
      targetPos,
      this.options.gridSize ?? 16,
      this.options.snapToGrid ?? true
    );
    const created = this.flow.addNode(nodeDraft, {
      select: true,
      focus: true,
      recordHistory: true,
    });
    this.announce(this.getEditorMessages().insertedPaletteNode.replace('{label}', created.label));
    return created;
  }

  applyDslText(text: string): boolean {
    if (this.destroyed) return false;
    const adapter = this.options.dslAdapter;
    if (!adapter) return false;

    this.lastDslText = text;
    this.dslPane?.setText(text);
    try {
      const parsed = adapter.parse(text, {
        autoLayout: true,
        defaultDirection: this.options.direction,
      });
      const merged = mergeParsedDslWithVisualState(parsed.config, this.lastValidConfig);
      if (this.options.defaultRouting) {
        merged.edges = merged.edges.map((e) =>
          e.routing ? e : { ...e, routing: this.options.defaultRouting }
        );
      }
      this.activeDslKind = parsed.kind;
      this.options = {
        ...this.options,
        direction: merged.direction ?? this.options.direction,
      };
      this.suppressCanvasToDsl = true;
      try {
        this.flow.applyGraphSnapshot(
          {
            nodes: merged.nodes,
            edges: merged.edges,
            groups: merged.groups ?? [],
            direction: merged.direction,
            diagramKind: parsed.kind,
            layoutMode: merged.layoutMode,
            sequence: merged.sequence,
            gitGraph: merged.gitGraph,
            timeline: merged.timeline,
            journey: merged.journey,
            packet: merged.packet,
            quadrant: merged.quadrant,
            timing: merged.timing,
          },
          { recordHistory: true, action: 'dsl', preserveSelection: true }
        );
      } finally {
        this.suppressCanvasToDsl = false;
      }

      this.lastDslError = null;
      this.updateLastValidSnapshot();
      this.dslPane?.markSynced(text);
      this.dslPane?.setError(null);
      this.palette.refresh();
      this.inspector.refresh();
      this.syncToolbarState();
      this.options.onDslError?.(null);
      this.options.onDslChange?.(this.getDslState());
      this.announce(this.getEditorMessages().dslApplied);
      return true;
    } catch (err) {
      const dslError = extractDslError(err);
      this.lastDslError = dslError;
      this.dslPane?.setError(dslError);
      this.options.onDslError?.(dslError);
      this.options.onDslChange?.(this.getDslState());
      return false;
    }
  }

  resetDslToLastValid(): void {
    if (this.destroyed || !this.options.dslAdapter || !this.dslPane) return;
    const validText = this.options.dslAdapter.serialize(this.lastValidConfig, {
      kind: this.activeDslKind,
    });
    this.lastDslText = validText;
    this.lastDslError = null;
    this.dslPane.setText(validText);
    this.dslPane.setError(null);
    this.options.onDslError?.(null);
    this.options.onDslChange?.(this.getDslState());
    this.announce(this.getEditorMessages().dslReset);
  }

  getFlow(): PallattuFlowCore {
    return this.flow;
  }

  getState(): PallattuFlowState {
    return this.flow.getState();
  }

  getDslText(): string {
    return this.dslPane ? this.dslPane.getText() : this.lastDslText;
  }

  getDslState(): FlowDslSyncState {
    return {
      text: this.getDslText(),
      kind: this.activeDslKind,
      error: this.lastDslError,
      lastValidConfig: this.lastValidConfig,
    };
  }

  captureDocumentSnapshot(): FlowEditorDocumentSnapshot {
    return {
      lastValidConfig: cloneFlowConfig(this.lastValidConfig),
      kind: this.activeDslKind,
      dslText: this.getDslText(),
      dslError: this.lastDslError ? { ...this.lastDslError } : null,
      viewport: { ...this.flow.getState().viewport },
    };
  }

  restoreDslDraft(dslText: string, dslError: FlowDslSyncError | null): void {
    if (this.destroyed) return;
    this.lastDslText = dslText;
    this.lastDslError = dslError ? { ...dslError } : null;
    this.dslPane?.setText(dslText);
    this.dslPane?.setError(this.lastDslError);
    this.options.onDslError?.(this.lastDslError);
    this.options.onDslChange?.(this.getDslState());
  }

  addNode(
    node: Omit<FlowNode, 'id'> & { id?: string },
    opts?: { select?: boolean; focus?: boolean; recordHistory?: boolean }
  ): FlowNode {
    return this.flow.addNode(node, opts);
  }

  updateNode(
    nodeId: string,
    patch: Partial<Omit<FlowNode, 'id'>>,
    opts?: { recordHistory?: boolean }
  ): FlowNode | null {
    return this.flow.updateNode(nodeId, patch, opts);
  }

  updateEdge(
    edgeId: string,
    patch: Partial<Omit<FlowEdge, 'id' | 'sourceNodeId' | 'targetNodeId'>>,
    opts?: { recordHistory?: boolean }
  ): FlowEdge | null {
    return this.flow.updateEdge(edgeId, patch, opts);
  }

  deleteSelection(): void {
    this.flow.deleteSelection();
  }

  undo(): boolean {
    const ok = this.flow.undo();
    this.syncToolbarState();
    this.inspector.refresh();
    return ok;
  }

  redo(): boolean {
    const ok = this.flow.redo();
    this.syncToolbarState();
    this.inspector.refresh();
    return ok;
  }

  autoLayout(options?: FlowAutoLayoutOptions): void {
    this.flow.autoLayout(options);
  }

  fitView(padding?: number): void {
    this.flow.fitView(padding);
  }

  exportSvg(): string {
    return this.flow.exportSvg();
  }

  downloadSvg(filename = 'pallattu-flow.svg'): string {
    return this.flow.downloadSvg(filename);
  }

  exportPngDataUrl(width = 1200, height = 800): Promise<string> {
    return this.flow.exportPngDataUrl(width, height);
  }

  update(nextOptions: Partial<PallattuFlowEditorOptions>): void {
    if (this.destroyed) return;
    const prevAdapter = this.options.dslAdapter;
    this.options = {
      ...this.options,
      ...nextOptions,
      dslAdapter: nextOptions.dslAdapter ?? prevAdapter,
    };
    if (nextOptions.theme) {
      this.root.setAttribute('data-theme', nextOptions.theme);
    }
    if (nextOptions.dir) {
      this.root.setAttribute('dir', nextOptions.dir);
    }
    if (nextOptions.showPalette !== undefined) this.showPalette = nextOptions.showPalette;
    if (nextOptions.showInspector !== undefined) this.showInspector = nextOptions.showInspector;
    if (nextOptions.showDsl !== undefined) this.showDsl = nextOptions.showDsl;

    const {
      dslAdapter: _a,
      initialDsl: _i,
      editorMessages: _em,
      onDslChange: _dc,
      onDslError: _de,
      showPalette: _sp,
      showInspector: _si,
      showDsl: _sd,
      showEditorToolbar: _st,
      dslSyncDebounceMs: _ds,
      paletteItems: _pi,
      onChange: _oc,
      onSelect: _os,
      onConnect: _ocn,
      onViewportChange: _ov,
      onFullscreenChange: _of,
      onError: _oe,
      ...flowOpts
    } = nextOptions;
    this.flow.update(flowOpts);

    if (nextOptions.initialDsl !== undefined && this.options.dslAdapter) {
      this.dslPane?.setText(nextOptions.initialDsl);
      this.applyDslText(nextOptions.initialDsl);
    } else if (
      nextOptions.nodes ||
      nextOptions.edges ||
      nextOptions.groups ||
      nextOptions.direction ||
      'sequence' in nextOptions ||
      'gitGraph' in nextOptions ||
      'timeline' in nextOptions ||
      'journey' in nextOptions ||
      'packet' in nextOptions ||
      'quadrant' in nextOptions ||
      'timing' in nextOptions ||
      'layoutMode' in nextOptions
    ) {
      const state = this.flow.getState();
      this.activeDslKind = (state.diagramKind as FlowDiagramKind | undefined) ?? this.inferKindFromFields(state);
      this.syncCanvasToDsl(true);
    }
    this.palette.refresh();
    this.inspector.refresh();
    this.dslPane?.refreshLabels();
    this.syncPanelVisibility();
    this.syncToolbarState();
    void this.config;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.root.removeEventListener('keydown', this.onRootKeyDown);
    this.dslPane?.destroy();
    this.inspector.destroy();
    this.palette.destroy();
    this.flow.destroy();
    this.container.replaceChildren();
  }
}

export function createFlowEditor(
  container: HTMLElement,
  options?: PallattuFlowEditorOptions,
  config?: FlowCoreConfig
): PallattuFlowEditor {
  return new PallattuFlowEditor(container, options, config);
}
