import { DataEngine, sanitizeMetricQuestion } from '@pallattu/data';
import { executeDeckAction, executeDeckWidgetActions, type ActionExecutionDeps } from './action-executor.js';
import type { PaginatedSheet } from './composition.js';
import { cloneConfig, serializeDeckConfig } from './config.js';
import {
  executeApplyBookmark,
  executeNavigateBack,
  executeRemoveBookmark,
  executeResetNavigationPath,
  executeSaveBookmark,
  executeUpdateBookmark,
  type DeckBookmarksDeps,
  type DeckNavigationDeps,
} from './deck-bookmarks-nav.js';
import {
  addDeckParameter,
  addDeckSection,
  computeDeckPaginatedPreview,
  getDeckParameterValues,
  moveDeckWidgetInNarrowLayout,
  removeDeckParameter,
  removeDeckSection,
  resetDeckParameters,
  setDeckLayoutViewport,
  setDeckNarrowLayout,
  setDeckPaginationConfig,
  setDeckParameterValue,
  setDeckParameterValues,
  setDeckPrintPreview,
  toggleDeckSectionCollapsed,
  toggleDeckWidgetNarrowHidden,
  updateDeckSection,
  type DeckCompositionHost,
} from './deck-composition-ops.js';
import { DeckDataFacade } from './deck-data-facade.js';
import { DeckMountController } from './deck-mount-controller.js';
import {
  addDeckAction,
  addDeckComment,
  addDeckFilterControl,
  addDeckPage,
  addDeckWidget,
  drillDownDeckWidget,
  duplicateDeckWidget,
  loadDeckConfig,
  removeDeckAction,
  removeDeckComment,
  removeDeckFilterControl,
  removeDeckPage,
  removeDeckWidget,
  resolveDeckComment,
  resolveInitialDeckConfig,
  setActiveDeckPage,
  updateDeckWidget,
  validateAndCloneDeckConfig,
  type DeckMutationHost,
} from './deck-mutation-ops.js';
import { applyDeckPatch, previewDeckPatch, type DeckPatchApplyResult, type DeckPatchOptions, type DeckPatchValidationResult } from './deck-patch.js';
import { seedBookmarkWidgetStates } from './deck-state-helpers.js';
import {
  downloadDeckXlsxBytes,
  exportDeckToXlsx,
  resolveWidgetExportSpec,
  selectExportTargetWidgets,
  type DeckXlsxAsyncExportOptions,
  type DeckXlsxAsyncExportResult,
  type DeckXlsxExportOptions,
  type DeckXlsxPartialWidget,
  type DeckXlsxUnsupportedWidget,
} from './deck-xlsx-export.js';
import { diagnoseDeckConfig, type DeckDiagnostic } from './diagnostics.js';
import { EventEmitter, type EventHandler } from './events.js';
import type { DeckExplainDetailProvider, DeckOpenAnalysisEvent } from './explain.js';
import { ExplainController } from './explain-controller.js';
import type { RemoveParameterOptions } from './parameters.js';
import { SaveCoordinator } from './save-coordinator.js';
import { DeckStore } from './store.js';
import type {
  AsyncDatasetDefinition,
  DatasetDefinition,
  DatasetRelationship,
  DatasetRow,
  DeckActionConfig,
  DeckActionExecutedEvent,
  DeckActionResetBehavior,
  DeckBookmarkConfig,
  DeckBookmarkScope,
  DeckCapabilities,
  DeckComment,
  DeckConfig,
  DeckDensity,
  DeckDirection,
  DeckDrillThroughEvent,
  DeckEventMap,
  DeckLayoutViewport,
  DeckMessages,
  DeckMode,
  DeckNarrowLayoutItem,
  DeckNavigationEntry,
  DeckOptions,
  DeckPageConfig,
  DeckPaginationConfig,
  DeckParameterConfig,
  DeckParameterValue,
  DeckSaveResult,
  DeckSaveStatus,
  DeckSectionConfig,
  DeckTheme,
  DeckThemeTokens,
  FieldSchema,
  FilterControlConfig,
  FilterRule,
  MeasureDefinition,
  MetricExplanation,
  QueryResult,
  QuerySpec,
  RegisteredDataset,
  SavedMetricQuestion,
  WidgetConfig,
  WidgetDefinition,
} from './types.js';
import { saveStatusText } from '../ui/deck-chrome.js';
import { WidgetRegistry } from '../widgets/registry.js';

export class Deck {
  private store: DeckStore;
  private events = new EventEmitter<DeckEventMap>();
  private registry = new WidgetRegistry();
  private dataEngine = new DataEngine();
  private dataFacade: DeckDataFacade;
  private mountController: DeckMountController;
  private explainController: ExplainController;
  private saveCoordinator: SaveCoordinator;
  private navigationStack: DeckNavigationEntry[] = [];
  private widgetStates = new Map<string, Record<string, unknown>>();
  private layoutViewport: DeckLayoutViewport = 'auto';
  private printPreview = false;
  private suppressNextDirtyMark = false;
  private hostRelationships = new Map<string, DatasetRelationship>();
  private appliedConfigRelationshipIds = new Set<string>();

  private showFormulaBar: boolean;
  private enableExplain: boolean;
  private capabilities: DeckCapabilities;
  private hostDir?: DeckDirection;
  private hostLocale?: string;
  private hostMessages?: DeckMessages;
  private onExplainDetail?: DeckExplainDetailProvider;
  private onOpenAnalysis?: (event: DeckOpenAnalysisEvent) => void;
  private onSave?: (config: DeckConfig, meta: { revision: number }) => void | DeckSaveResult | Promise<void | DeckSaveResult>;
  private onDrillThrough?: (event: DeckDrillThroughEvent) => void;
  private onActionExecuted?: (event: DeckActionExecutedEvent) => void;
  private onBookmarkChange?: (event: { bookmarks: DeckBookmarkConfig[]; activeBookmarkId: string | null }) => void;
  private onParameterChange?: (event: { parameterId?: string; values: Record<string, DeckParameterValue> }) => void;

  constructor(options: DeckOptions = {}) {
    const initialConfig = resolveInitialDeckConfig(options);
    const initialMode = options.capabilities?.allowEdit === false ? 'view' : (options.mode ?? 'view');
    this.store = new DeckStore(initialConfig, initialMode, options.maxHistory ?? 50);
    seedBookmarkWidgetStates(initialConfig, this.widgetStates);
    this.showFormulaBar = options.showFormulaBar ?? true;
    this.enableExplain = options.enableExplain ?? false;
    this.capabilities = options.capabilities ?? {};
    this.hostDir = options.dir;
    this.hostLocale = options.locale;
    this.hostMessages = options.messages ? cloneConfig(options.messages) : undefined;
    this.onExplainDetail = options.onExplainDetail;
    this.onOpenAnalysis = options.onOpenAnalysis;
    this.onSave = options.onSave;
    this.onDrillThrough = options.onDrillThrough;
    this.onActionExecuted = options.onActionExecuted;
    this.onBookmarkChange = options.onBookmarkChange;
    this.onParameterChange = options.onParameterChange;

    this.dataFacade = new DeckDataFacade({
      dataEngine: this.dataEngine,
      getConfig: () => this.store.getConfig(),
      getParameterValues: () => this.getParameterValues(),
      isMounted: () => this.mountController.isMounted(),
      onAsyncDistinctLoaded: () => this.mountController.render(),
    });

    this.saveCoordinator = new SaveCoordinator({
      initialRevision: initialConfig.revision ?? 1,
      autosaveDelayMs: Math.max(0, options.autosaveDelayMs ?? 0),
      getConfig: () => this.store.getConfig(),
      onSave: options.onSave,
      onRevisionAccepted: (revision) => this.store.setRevision(revision),
      onStatusChange: (status) => {
        if (this.mountController.hasToolbar()) {
          this.mountController.renderToolbar(this.store.getConfig(), this.store.getMode());
        }
        if (status.status === 'saved' || status.status === 'error' || status.status === 'conflict') {
          this.mountController.announce(saveStatusText(status));
        }
      },
      onSaved: (savedConfig) => this.events.emit('save', { config: savedConfig }),
    });

    this.explainController = new ExplainController({
      getConfig: () => this.store.getConfig(),
      getParameterValues: () => this.getParameterValues(),
      getDataEngine: () => this.dataEngine,
      isAsyncDataset: (datasetId) => this.dataFacade.isAsyncDataset(datasetId),
      queryAsync: (spec, widgetId, signal) => this.dataFacade.queryAsync(spec, widgetId, signal),
      filterRulesForWidget: (datasetId, widgetId) => this.dataFacade.filterRulesForWidget(datasetId, widgetId),
      isEnableExplain: () => this.enableExplain,
      isAllowShare: () => this.capabilities.allowShare !== false,
      getOnExplainDetail: () => this.onExplainDetail,
      getOnOpenAnalysis: () => this.onOpenAnalysis,
      saveMetricQuestion: (question) => this.saveMetricQuestion(question),
      emitExplainMetric: (payload) => this.events.emit('explainMetric', payload),
      emitOpenAnalysis: (event) => this.events.emit('openAnalysis', event),
      announce: (message) => this.mountController.announce(message),
    });

    this.mountController = new DeckMountController({
      store: this.store,
      events: this.events,
      registry: this.registry,
      dataEngine: this.dataEngine,
      dataFacade: this.dataFacade,
      saveCoordinator: this.saveCoordinator,
      explainController: this.explainController,
      capabilities: this.capabilities,
      getMessages: () => this.getMessages(),
      getDir: () => this.getDir(),
      showToolbar: options.showToolbar ?? true,
      showFormulaBar: this.showFormulaBar,
      hasOnSave: Boolean(this.onSave),
      getLayoutViewport: () => this.layoutViewport,
      isPrintPreview: () => this.printPreview,
      getNavigationStack: () => this.getNavigationStack(),
      getWidgetStates: () => this.widgetStates,
      getActivePageId: () => this.getActivePageId(),
      getParameterValues: () => this.getParameterValues(),
      isWidgetExplainable: (w) => this.explainController.isWidgetExplainable(w),
      onSetMode: (mode) => this.setMode(mode),
      onUndo: () => this.undo(),
      onRedo: () => this.redo(),
      onSave: () => this.save(),
      onSetFilters: (filters) => this.setFilters(filters),
      onClearFilters: () => this.clearFilters(),
      onAddFilterControl: (c) => this.addFilterControl(c),
      onRemoveFilterControl: (id) => this.removeFilterControl(id),
      onAddWidget: (w) => this.addWidget(w),
      onUpdateWidget: (id, patch) => this.updateWidget(id, patch),
      onRemoveWidget: (id) => this.removeWidget(id),
      onDuplicateWidget: (id) => this.duplicateWidget(id),
      onAddAction: (a) => this.addAction(a),
      onRemoveAction: (id) => this.removeAction(id),
      onAddRelationship: (rel) => this.addConfigRelationship(rel),
      onSetParameterValue: (id, v) => this.setParameterValue(id, v),
      onResetParameters: () => this.resetParameters(),
      onAddParameter: (p) => this.addParameter(p),
      onRemoveParameter: (id, opts) => this.removeParameter(id, opts),
      onAddSection: (s) => this.addSection(s),
      onToggleSectionCollapsed: (id) => this.toggleSectionCollapsed(id),
      onMoveWidgetInNarrowLayout: (id, delta) => this.moveWidgetInNarrowLayout(id, delta),
      onToggleWidgetNarrowHidden: (id) => this.toggleWidgetNarrowHidden(id),
      onSetLayoutViewport: (vp) => this.setLayoutViewport(vp),
      onSetPrintPreview: (en) => this.setPrintPreview(en),
      onSetActivePage: (id) => this.setActivePage(id),
      onAddPage: (title) => this.addPage(title),
      onApplyBookmark: (id) => this.applyBookmark(id),
      onRemoveBookmark: (id) => this.removeBookmark(id),
      onSaveBookmark: (input) => this.saveBookmark(input),
      onNavigateBack: () => this.navigateBack(),
      onResetNavigationPath: () => this.resetNavigationPath(),
      onExplainWidgetMetric: (id, opts) => this.explainWidgetMetric(id, opts),
      onExecuteWidgetActions: (id, trigger, detail) => executeDeckWidgetActions(id, trigger, detail, this.getActionExecutionDeps()),
      onEmitDrillThrough: (event) => {
        this.events.emit('drillThrough', event);
        this.onDrillThrough?.(event);
      },
    });

    this.events.on('change', () => {
      if (this.suppressNextDirtyMark) {
        this.suppressNextDirtyMark = false;
        return;
      }
      this.saveCoordinator.markDirty();
    });
    this.store.subscribe(() => this.syncConfigRelationships());
    for (const dataset of options.datasets ?? []) this.registerDataset(dataset);
    for (const source of options.asyncSources ?? []) this.registerAsyncSource(source);
    for (const rel of options.relationships ?? []) this.registerRelationship(rel);
    this.syncConfigRelationships();
    for (const measure of options.measures ?? []) this.registerMeasure(measure);
    for (const widgetDef of options.widgets ?? []) this.registry.register(widgetDef);
  }

  mount(target: HTMLElement | string): this {
    this.mountController.mount(target);
    return this;
  }

  destroy(): void {
    this.saveCoordinator.destroy();
    this.mountController.unmount();
  }

  on<K extends keyof DeckEventMap>(event: K, handler: EventHandler<DeckEventMap[K]>): () => void {
    return this.events.on(event, handler);
  }

  off<K extends keyof DeckEventMap>(event: K, handler: EventHandler<DeckEventMap[K]>): void {
    this.events.off(event, handler);
  }

  getMode(): DeckMode { return this.store.getMode(); }
  getShowToolbar(): boolean { return this.mountController.getShowToolbar(); }
  setShowToolbar(show: boolean): void { this.mountController.setShowToolbar(show); }

  setMode(mode: DeckMode): void {
    const resolvedMode: DeckMode =
      this.capabilities.allowEdit === false ? 'view' : mode;
    if (this.store.getMode() === resolvedMode) return;
    this.store.setMode(resolvedMode);
    this.events.emit('modeChange', { mode: resolvedMode });
  }

  getSelectedWidgetId(): string | null { return this.store.getState().selectedWidgetId; }

  selectWidget(widgetId: string | null): void {
    if (this.store.getState().selectedWidgetId === widgetId) return;
    this.store.selectWidget(widgetId);
    this.events.emit('widgetSelect', { widgetId });
  }

  setTheme(theme: DeckTheme): void {
    if (this.store.getConfig().theme === theme) return;
    this.store.setTheme(theme);
    this.events.emit('change', { config: this.store.getConfig() });
  }

  setThemeTokens(themeTokens: DeckThemeTokens | undefined): void {
    this.store.setThemeTokens(themeTokens);
    this.events.emit('change', { config: this.store.getConfig() });
  }

  setDensity(density: DeckDensity | undefined): void {
    if (this.store.getConfig().density === density) return;
    this.store.setDensity(density);
    this.events.emit('change', { config: this.store.getConfig() });
  }

  getDir(): DeckDirection | undefined {
    return this.hostDir ?? this.store.getConfig().dir;
  }

  setDir(dir: DeckDirection | undefined): void {
    if (this.hostDir === dir && this.store.getConfig().dir === dir) return;
    this.hostDir = dir;
    this.mountController.refreshDir();
  }

  getLocale(): string | undefined {
    return this.hostLocale ?? this.store.getConfig().locale;
  }

  getMessages(): DeckMessages {
    return {
      ...(this.store.getConfig().messages ?? {}),
      ...(this.hostMessages ?? {}),
    };
  }

  /**
   * Returns field schemas for all registered in-memory and async datasets.
   */
  getDatasetSchemas(): Record<string, FieldSchema[]> { return this.dataFacade.getDatasetSchemas(); }

  /**
   * Returns an opaque token representing the current report ID, load generation,
   * and edit generation for staleness checks on authoring proposals.
   */
  getAuthoringStateToken(): string {
    return this.store.getAuthoringStateToken();
  }

  /**
   * Applies a validated DeckConfig snapshot atomically onto the undo stack.
   */
  applyConfigSnapshot(nextConfig: DeckConfig): void {
    const prevFiltersJson = JSON.stringify(this.store.getConfig().filters);
    const prevSelected = this.store.getState().selectedWidgetId;
    this.store.applyConfigSnapshot(validateAndCloneDeckConfig(nextConfig));
    const afterCfg = this.store.getConfig();
    const nextSelected = this.store.getState().selectedWidgetId;
    if (prevSelected !== nextSelected) {
      this.events.emit('widgetSelect', { widgetId: nextSelected });
    }
    if (JSON.stringify(afterCfg.filters) !== prevFiltersJson) {
      this.events.emit('filterChange', { filters: afterCfg.filters });
    }
    this.events.emit('change', { config: afterCfg });
  }

  previewPatch(patch: unknown, opts: Omit<DeckPatchOptions, 'datasetSchemas'> = {}): DeckPatchValidationResult {
    return previewDeckPatch(this.store.getConfig(), patch, { ...opts, datasetSchemas: this.getDatasetSchemas() });
  }

  applyPatch(patch: unknown, opts: Omit<DeckPatchOptions, 'datasetSchemas'> = {}): DeckPatchApplyResult {
    return applyDeckPatch(this, patch, opts);
  }

  getComments(widgetId?: string): DeckComment[] {
    const all = this.store.getConfig().comments ?? [];
    return widgetId ? all.filter((c) => c.widgetId === widgetId) : [...all];
  }

  addComment(input: Omit<DeckComment, 'id' | 'createdAt'> & { id?: string; createdAt?: string }): DeckComment {
    return addDeckComment(this.getMutationHost(), input);
  }

  resolveComment(commentId: string, resolved = true): boolean {
    return resolveDeckComment(this.getMutationHost(), commentId, resolved);
  }

  removeComment(commentId: string): boolean {
    return removeDeckComment(this.getMutationHost(), commentId);
  }

  /**
   * Runs static and semantic diagnostics against the active config and registered datasets.
   */
  diagnose(): DeckDiagnostic[] {
    const datasetIds = [...this.dataEngine.listDatasets().map((d) => d.id), ...this.dataFacade.listAsyncIds()];
    return diagnoseDeckConfig(this.store.getConfig(), { datasetIds, datasetSchemas: this.getDatasetSchemas() });
  }

  registerDataset(dataset: DatasetDefinition): RegisteredDataset {
    const registered = this.dataFacade.registerDataset(dataset);
    if (this.mountController.isMounted()) this.mountController.render();
    return registered;
  }

  registerAsyncSource(source: AsyncDatasetDefinition): void {
    this.dataFacade.registerAsyncSource(source);
    if (this.mountController.isMounted()) this.mountController.render();
  }

  removeDataset(id: string): boolean {
    const removed = this.dataFacade.removeDataset(id);
    if (removed && this.mountController.isMounted()) this.mountController.render();
    return removed;
  }

  isAsyncDataset(datasetId: string): boolean { return this.dataFacade.isAsyncDataset(datasetId); }

  registerRelationship(relationship: DatasetRelationship): void {
    this.hostRelationships.set(relationship.id, cloneConfig(relationship));
    this.dataEngine.registerRelationship(relationship);
    if (this.mountController.isMounted()) this.mountController.render();
  }

  addConfigRelationship(relationship: DatasetRelationship): void {
    this.store.addRelationship(relationship);
    this.events.emit('change', { config: this.store.getConfig() });
  }

  private syncConfigRelationships(): void {
    const configRels = this.store.getConfig().relationships ?? [];
    const nextIds = new Set(configRels.map((r) => r.id));
    for (const oldId of this.appliedConfigRelationshipIds) {
      if (nextIds.has(oldId)) continue;
      const hostRel = this.hostRelationships.get(oldId);
      if (hostRel) {
        this.dataEngine.registerRelationship(hostRel);
      } else {
        this.dataEngine.removeRelationship(oldId);
      }
    }
    for (const rel of configRels) {
      this.dataEngine.registerRelationship(rel);
    }
    this.appliedConfigRelationshipIds = nextIds;
  }

  getRelationships(): DatasetRelationship[] { return this.dataEngine.getRelationships(); }

  registerMeasure(measure: MeasureDefinition): void {
    this.dataEngine.registerMeasure(measure);
    if (this.mountController.isMounted()) this.mountController.render();
  }

  getMeasures(): MeasureDefinition[] { return this.dataEngine.getMeasures(); }
  invalidateAsyncCache(datasetId?: string): void { this.dataFacade.invalidateAsyncCache(datasetId); }

  refreshData(datasetId?: string): void {
    this.invalidateAsyncCache(datasetId);
    if (this.mountController.isMounted()) this.mountController.render();
  }

  updateDatasetRows(id: string, rows: DatasetRow[], schema?: FieldSchema[]): RegisteredDataset {
    const updated = this.dataFacade.updateDatasetRows(id, rows, schema);
    if (this.mountController.isMounted()) this.mountController.render();
    return updated;
  }

  getDataset(datasetId: string): RegisteredDataset | undefined { return this.dataFacade.getDataset(datasetId); }
  async queryAsync(spec: QuerySpec, widgetId?: string, signal?: AbortSignal): Promise<QueryResult> {
    return this.dataFacade.queryAsync(spec, widgetId, signal);
  }
  getDataEngine(): DataEngine { return this.dataEngine; }
  query(spec: QuerySpec, widgetId?: string): QueryResult { return this.dataFacade.query(spec, widgetId); }
  getDistinctValues(datasetId: string, field: string, widgetId?: string): unknown[] {
    return this.dataFacade.getDistinctValues(datasetId, field, widgetId);
  }

  registerWidget(definition: WidgetDefinition): void {
    this.registry.register(definition);
    if (this.mountController.isMounted()) this.mountController.render();
  }

  addWidget(widget: Omit<WidgetConfig, 'position'> & { position?: WidgetConfig['position'] }): WidgetConfig {
    return addDeckWidget(this.getMutationHost(), widget);
  }

  updateWidget(widgetId: string, patch: Partial<Omit<WidgetConfig, 'id'>>): WidgetConfig {
    return updateDeckWidget(this.getMutationHost(), widgetId, patch);
  }

  removeWidget(widgetId: string): boolean {
    return removeDeckWidget(this.getMutationHost(), widgetId);
  }

  refreshWidget(id: string): void { this.mountController.refreshWidget(id); }
  toggleExpandWidget(id: string): void { this.mountController.toggleExpandWidget(id); }

  setFilters(filters: FilterRule[]): void {
    this.store.setFilters(filters);
    this.events.emit('filterChange', { filters: this.store.getConfig().filters });
    this.events.emit('change', { config: this.store.getConfig() });
  }

  clearFilters(): void { this.setFilters([]); }

  getParameters(): DeckParameterConfig[] { return cloneConfig(this.store.getConfig().parameters ?? []); }
  getParameterValues(): Record<string, DeckParameterValue> { return getDeckParameterValues(this.store.getConfig()); }
  getParameterValue(id: string): DeckParameterValue | undefined { return this.getParameterValues()[id]; }
  setParameterValue(id: string, value: DeckParameterValue): void { setDeckParameterValue(this.getCompositionHost(), id, value); }
  setParameterValues(values: Record<string, DeckParameterValue>): void { setDeckParameterValues(this.getCompositionHost(), values); }
  resetParameters(): void { resetDeckParameters(this.getCompositionHost()); }
  addParameter(param: DeckParameterConfig): DeckParameterConfig { return addDeckParameter(this.getCompositionHost(), param); }
  removeParameter(id: string, options?: RemoveParameterOptions): boolean {
    return removeDeckParameter(this.getCompositionHost(), id, options);
  }

  getSections(): DeckSectionConfig[] { return cloneConfig(this.store.getConfig().sections ?? []); }
  addSection(section: DeckSectionConfig): DeckSectionConfig { return addDeckSection(this.getCompositionHost(), section); }
  updateSection(sectionId: string, patch: Partial<Omit<DeckSectionConfig, 'id'>>): DeckSectionConfig | null {
    return updateDeckSection(this.getCompositionHost(), sectionId, patch);
  }
  removeSection(sectionId: string): boolean { return removeDeckSection(this.getCompositionHost(), sectionId); }
  toggleSectionCollapsed(sectionId: string): boolean { return toggleDeckSectionCollapsed(this.getCompositionHost(), sectionId); }

  getNarrowLayout(): DeckNarrowLayoutItem[] { return cloneConfig(this.store.getConfig().narrowLayout ?? []); }
  setNarrowLayout(items: DeckNarrowLayoutItem[]): void { setDeckNarrowLayout(this.getCompositionHost(), items); }
  moveWidgetInNarrowLayout(widgetId: string, delta: -1 | 1): DeckNarrowLayoutItem[] {
    return moveDeckWidgetInNarrowLayout(this.getCompositionHost(), widgetId, delta);
  }
  toggleWidgetNarrowHidden(widgetId: string): DeckNarrowLayoutItem[] {
    return toggleDeckWidgetNarrowHidden(this.getCompositionHost(), widgetId);
  }

  getPaginationConfig(): DeckPaginationConfig | undefined {
    return this.store.getConfig().pagination ? cloneConfig(this.store.getConfig().pagination) : undefined;
  }
  setPaginationConfig(pagination: DeckPaginationConfig | undefined): void {
    setDeckPaginationConfig(this.getCompositionHost(), pagination);
  }
  getLayoutViewport(): DeckLayoutViewport { return this.layoutViewport; }
  setLayoutViewport(viewport: DeckLayoutViewport): void { setDeckLayoutViewport(this.getCompositionHost(), viewport); }
  isPrintPreview(): boolean { return this.printPreview; }
  setPrintPreview(enabled: boolean): void { setDeckPrintPreview(this.getCompositionHost(), enabled); }
  getPaginatedPreview(): PaginatedSheet[] { return computeDeckPaginatedPreview(this.getCompositionHost()); }

  explainWidgetMetric(
    widgetId: string,
    selection?: {
      measureField?: string;
      measureLabel?: string;
      groupValues?: Record<string, unknown>;
      title?: string;
      splitByField?: string;
      triggerEl?: HTMLElement | null;
    }
  ): MetricExplanation | null {
    return this.explainController.explainWidgetMetric(widgetId, selection);
  }

  openSavedQuestion(questionOrRaw: SavedMetricQuestion | string, triggerEl?: HTMLElement | null): MetricExplanation | null {
    return this.explainController.openSavedQuestion(questionOrRaw, triggerEl);
  }

  saveMetricQuestion(question: SavedMetricQuestion): void {
    const clean = sanitizeMetricQuestion(question);
    this.store.saveQuestion(clean);
    this.events.emit('change', { config: this.store.getConfig() });
    this.mountController.announce(`Saved question ${clean.title}.`);
  }

  getSavedQuestions(): SavedMetricQuestion[] { return cloneConfig(this.store.getConfig().savedQuestions ?? []); }
  closeExplainDrawer(restoreFocus = false): void { this.explainController.close(restoreFocus); }

  drillDown(
    widgetId: string,
    field: string,
    value: unknown,
    options?: { scope?: 'global' | 'dataset' | 'widget'; targetDatasetId?: string; targetWidgetIds?: string[] }
  ): void {
    drillDownDeckWidget(this.getMutationHost(), widgetId, field, value, options);
  }

  addFilterControl(control: FilterControlConfig): void { addDeckFilterControl(this.getMutationHost(), control); }
  removeFilterControl(controlId: string): boolean { return removeDeckFilterControl(this.getMutationHost(), controlId); }
  duplicateWidget(widgetId: string): WidgetConfig | null { return duplicateDeckWidget(this.getMutationHost(), widgetId); }

  undo(): boolean {
    const prevSelected = this.store.getState().selectedWidgetId;
    const prevFiltersJson = JSON.stringify(this.store.getConfig().filters);
    const changed = this.store.undo();
    if (changed) {
      const afterCfg = this.store.getConfig();
      const nextSelected = this.store.getState().selectedWidgetId;
      if (prevSelected !== nextSelected) {
        this.events.emit('widgetSelect', { widgetId: nextSelected });
        if (nextSelected === null) {
          this.mountController.focusSurvivingWidgetOrAddWidget();
        }
      }
      if (JSON.stringify(afterCfg.filters) !== prevFiltersJson) {
        this.events.emit('filterChange', { filters: afterCfg.filters });
      }
      this.events.emit('change', { config: afterCfg });
    }
    return changed;
  }

  redo(): boolean {
    const prevSelected = this.store.getState().selectedWidgetId;
    const prevFiltersJson = JSON.stringify(this.store.getConfig().filters);
    const changed = this.store.redo();
    if (changed) {
      const afterCfg = this.store.getConfig();
      const nextSelected = this.store.getState().selectedWidgetId;
      if (prevSelected !== nextSelected) {
        this.events.emit('widgetSelect', { widgetId: nextSelected });
        if (nextSelected === null) {
          this.mountController.focusSurvivingWidgetOrAddWidget();
        }
      }
      if (JSON.stringify(afterCfg.filters) !== prevFiltersJson) {
        this.events.emit('filterChange', { filters: afterCfg.filters });
      }
      this.events.emit('change', { config: afterCfg });
    }
    return changed;
  }

  loadConfig(input: DeckConfig | string): void { loadDeckConfig(this.getMutationHost(), input); }
  getBookmarks(): DeckBookmarkConfig[] { return cloneConfig(this.store.getConfig().bookmarks ?? []); }

  getActiveBookmarkId(): string | null {
    const cfg = this.store.getConfig();
    if (!cfg.activeBookmarkId || !cfg.bookmarks?.some((b) => b.id === cfg.activeBookmarkId)) return null;
    return cfg.activeBookmarkId;
  }

  saveBookmark(input: { id?: string; name: string; description?: string; scope?: DeckBookmarkScope }): DeckBookmarkConfig {
    return executeSaveBookmark(input, this.getBookmarksDeps());
  }
  applyBookmark(bookmarkId: string): DeckBookmarkConfig | null { return executeApplyBookmark(bookmarkId, this.getBookmarksDeps()); }
  updateBookmark(bookmarkId: string, patch: { name?: string; description?: string; captureCurrent?: boolean } = {}): DeckBookmarkConfig | null {
    return executeUpdateBookmark(bookmarkId, patch, this.getBookmarksDeps());
  }
  removeBookmark(bookmarkId: string): boolean { return executeRemoveBookmark(bookmarkId, this.getBookmarksDeps()); }

  clearActiveBookmark(): boolean {
    const cleared = this.store.clearActiveBookmark();
    if (!cleared) return false;
    const bmEvent = {
      bookmarks: this.getBookmarks(),
      activeBookmarkId: this.getActiveBookmarkId(),
    };
    this.events.emit('bookmarkChange', bmEvent);
    this.onBookmarkChange?.(bmEvent);
    this.events.emit('change', { config: this.store.getConfig() });
    return true;
  }

  exportConfig(): DeckConfig { return this.store.getConfig(); }
  exportConfigJSON(pretty = true): string { return serializeDeckConfig(this.store.getConfig(), pretty); }

  exportXlsx(options: DeckXlsxExportOptions = {}): Uint8Array {
    const config = this.store.getConfig();
    const scope = options.scope ?? 'allPages';
    const includeSummary = options.includeSummary !== false;
    const includeCharts = options.includeCharts !== false;
    const targetWidgets = selectExportTargetWidgets(config, scope, this.getActivePageId());
    const exportableWidgets = targetWidgets.filter(
      (w) =>
        w.type === 'table' ||
        (includeCharts && w.type === 'chart') ||
        (includeSummary && w.type === 'kpi')
    );

    const remoteWidgets: DeckXlsxUnsupportedWidget[] = [];
    for (const widget of exportableWidgets) {
      const spec = resolveWidgetExportSpec(widget);
      if (spec && this.isAsyncDataset(spec.datasetId)) {
        remoteWidgets.push({
          widgetId: widget.id,
          title: widget.title || widget.id,
          datasetId: spec.datasetId,
          reason: 'Remote dataset requires async export.',
        });
      }
    }

    if (remoteWidgets.length > 0 && options.remoteWidgets !== 'omit') {
      const summary = remoteWidgets
        .map((w) => `"${w.title}" (${w.widgetId}, dataset "${w.datasetId}")`)
        .join(', ');
      throw new Error(
        `Cannot export remote widget(s) synchronously: ${summary}. Use deck.exportXlsxAsync() for remote worksheets or pass { remoteWidgets: "omit" }.`
      );
    }

    if (remoteWidgets.length > 0) {
      options.onUnsupportedWidgets?.(remoteWidgets);
    }

    const resultCache = new Map<string, QueryResult>();
    const runQuery = (widget: WidgetConfig): QueryResult => {
      const cached = resultCache.get(widget.id);
      if (cached) return cached;
      const spec = resolveWidgetExportSpec(widget);
      const res = spec ? this.query(spec, widget.id) : { rows: [], totalRows: 0, schema: [] };
      resultCache.set(widget.id, res);
      return res;
    };

    return exportDeckToXlsx(
      {
        config,
        activePageId: this.getActivePageId(),
        filters: config.filters,
        parameters: this.getParameterValues(),
        queryWidget: (widget) => runQuery(widget).rows,
        getWidgetSchema: (widget) => runQuery(widget).schema,
      },
      {
        ...options,
        ...(remoteWidgets.length > 0
          ? { omittedWidgets: [...(options.omittedWidgets ?? []), ...remoteWidgets] }
          : {}),
      }
    );
  }

  async exportXlsxAsync(
    options: DeckXlsxAsyncExportOptions = {}
  ): Promise<DeckXlsxAsyncExportResult> {
    const config = this.store.getConfig();
    const scope = options.scope ?? 'allPages';
    const includeSummary = options.includeSummary !== false;
    const includeCharts = options.includeCharts !== false;
    const targetWidgets = selectExportTargetWidgets(config, scope, this.getActivePageId());
    const exportableWidgets = targetWidgets.filter(
      (w) =>
        w.type === 'table' ||
        (includeCharts && w.type === 'chart') ||
        (includeSummary && w.type === 'kpi')
    );

    const rowsByWidget = new Map<string, DatasetRow[]>();
    const schemaByWidget = new Map<string, FieldSchema[]>();
    const skippedWidgets: DeckXlsxUnsupportedWidget[] = [];
    const partialWidgets: DeckXlsxPartialWidget[] = [];
    const exportedWidgetIds: string[] = [];

    for (const widget of exportableWidgets) {
      const spec = resolveWidgetExportSpec(widget);
      if (!spec) {
        rowsByWidget.set(widget.id, []);
        exportedWidgetIds.push(widget.id);
        continue;
      }

      if (!this.isAsyncDataset(spec.datasetId)) {
        const res = this.query(spec, widget.id);
        rowsByWidget.set(widget.id, res.rows);
        schemaByWidget.set(widget.id, res.schema);
        exportedWidgetIds.push(widget.id);
        continue;
      }

      if (options.remoteWidgets === 'omit') {
        skippedWidgets.push({
          widgetId: widget.id,
          title: widget.title || widget.id,
          datasetId: spec.datasetId,
          reason: 'Omitted by remoteWidgets: "omit".',
        });
        continue;
      }

      try {
        const filters = this.dataFacade.filterRulesForWidget(spec.datasetId, widget.id);
        const res = options.resolveRemoteWidget
          ? await options.resolveRemoteWidget({
              widget,
              spec,
              filters,
              signal: options.signal,
            })
          : await this.queryAsync(spec, widget.id, options.signal);

        const isPartial =
          ('partial' in res && res.partial === true) ||
          (typeof res.totalRows === 'number' && res.rows.length < res.totalRows);
        if (isPartial) {
          if (!options.allowPartial) {
            throw new Error(
              `Remote widget "${widget.title || widget.id}" (${widget.id}) returned partial results (${res.rows.length}${res.totalRows !== undefined ? ` of ${res.totalRows}` : ''} rows). Pass { allowPartial: true } to export partial data.`
            );
          }
          partialWidgets.push({
            widgetId: widget.id,
            title: widget.title || widget.id,
            datasetId: spec.datasetId,
            exportedRows: res.rows.length,
            ...(res.totalRows !== undefined ? { totalRows: res.totalRows } : {}),
            ...('note' in res && res.note ? { note: res.note } : {}),
          });
        }

        rowsByWidget.set(widget.id, res.rows);
        if (res.schema) schemaByWidget.set(widget.id, res.schema);
        exportedWidgetIds.push(widget.id);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(
          `Failed to export remote widget "${widget.title || widget.id}" (${widget.id}): ${message}`
        );
      }
    }

    if (skippedWidgets.length > 0) {
      options.onUnsupportedWidgets?.(skippedWidgets);
    }

    const bytes = exportDeckToXlsx(
      {
        config,
        activePageId: this.getActivePageId(),
        filters: config.filters,
        parameters: this.getParameterValues(),
        queryWidget: (widget) => rowsByWidget.get(widget.id) ?? [],
        getWidgetSchema: (widget) => schemaByWidget.get(widget.id),
      },
      {
        ...options,
        ...(skippedWidgets.length > 0
          ? { omittedWidgets: [...(options.omittedWidgets ?? []), ...skippedWidgets] }
          : {}),
        ...(partialWidgets.length > 0
          ? { partialWidgets: [...(options.partialWidgets ?? []), ...partialWidgets] }
          : {}),
      }
    );

    return { bytes, exportedWidgetIds, skippedWidgets, partialWidgets };
  }

  async downloadXlsxAsync(
    filename?: string,
    options: DeckXlsxAsyncExportOptions = {}
  ): Promise<DeckXlsxAsyncExportResult> {
    const result = await this.exportXlsxAsync(options);
    downloadDeckXlsxBytes(result.bytes, filename ?? options.filename ?? 'pallattu-dashboard.xlsx');
    return result;
  }

  downloadXlsx(filename?: string, options: DeckXlsxExportOptions = {}): Uint8Array {
    const bytes = this.exportXlsx(options);
    return downloadDeckXlsxBytes(bytes, filename ?? options.filename ?? 'pallattu-dashboard.xlsx');
  }

  getSaveStatus(): DeckSaveStatus { return this.saveCoordinator.getStatus(); }
  resolveSaveConflict(options: { revision?: number; config?: DeckConfig } = {}): void {
    if (options.config !== undefined) {
      this.applyConfigSnapshot(options.config);
    }
    if (typeof options.revision === 'number') {
      this.store.setRevision(Math.max(1, options.revision));
    }
    this.saveCoordinator.resolveConflict({ revision: options.revision });
  }
  getActions(): DeckActionConfig[] { return cloneConfig(this.store.getConfig().actions ?? []); }
  addAction(action: DeckActionConfig): DeckActionConfig { return addDeckAction(this.getMutationHost(), action); }
  removeAction(actionId: string): boolean { return removeDeckAction(this.getMutationHost(), actionId); }
  getNavigationStack(): DeckNavigationEntry[] { return cloneConfig(this.navigationStack); }
  canNavigateBack(): boolean { return this.navigationStack.length > 0; }
  navigateBack(overrideResetBehavior?: DeckActionResetBehavior): DeckNavigationEntry | null {
    return executeNavigateBack(overrideResetBehavior, this.getNavigationDeps());
  }
  resetNavigationPath(): void { executeResetNavigationPath(this.getNavigationDeps()); }

  triggerAction(actionId: string, payload: Omit<DeckDrillThroughEvent, 'widgetId'>): boolean {
    const action = (this.store.getConfig().actions ?? []).find((a) => a.id === actionId);
    if (!action) return false;
    return executeDeckAction(action, action.sourceWidgetId, payload, this.getActionExecutionDeps());
  }

  getActivePageId(): string | null {
    const cfg = this.store.getConfig();
    if (!cfg.pages || cfg.pages.length === 0) return null;
    return cfg.activePageId && cfg.pages.some((p) => p.id === cfg.activePageId) ? cfg.activePageId : cfg.pages[0]!.id;
  }

  setActivePage(pageId: string): void { setActiveDeckPage(this.getMutationHost(), pageId); }
  addPage(title: string): DeckPageConfig { return addDeckPage(this.getMutationHost(), title); }
  removePage(pageId: string): boolean { return removeDeckPage(this.getMutationHost(), pageId); }
  async save(): Promise<DeckConfig> { return this.saveCoordinator.save(); }

  private getCompositionHost(): DeckCompositionHost {
    return {
      store: this.store,
      events: this.events,
      getActivePageId: () => this.getActivePageId(),
      getLayoutViewport: () => this.layoutViewport,
      setLayoutViewportState: (viewport) => { this.layoutViewport = viewport; },
      isPrintPreview: () => this.printPreview,
      setPrintPreviewState: (enabled) => { this.printPreview = enabled; },
      isMounted: () => this.mountController.isMounted(),
      render: () => this.mountController.render(),
      resizeMountedWidgetsAsync: () => this.mountController.resizeMountedWidgetsAsync(),
      announce: (message) => this.mountController.announce(message),
      onParameterChange: this.onParameterChange,
    };
  }

  private getMutationHost(): DeckMutationHost {
    return {
      store: this.store,
      events: this.events,
      dataEngine: this.dataEngine,
      registry: this.registry,
      toLayoutItems: (pageId) => this.mountController.toLayoutItems(pageId),
      getActivePageId: () => this.getActivePageId(),
      getExpandedWidgetId: () => this.mountController.getExpandedWidgetId(),
      collapseExpandedWidget: (restoreFocus) => this.mountController.collapseExpandedWidget(restoreFocus),
      deleteWidgetState: (widgetId) => { this.widgetStates.delete(widgetId); },
      setFilters: (filters) => this.setFilters(filters),
      clearNavigationStack: () => { this.navigationStack = []; },
      filterNavigationStack: (pred) => { this.navigationStack = this.navigationStack.filter(pred); },
      getNavigationStack: () => this.getNavigationStack(),
      setBookmarkFormOpen: (open) => this.mountController.setBookmarkFormOpen(open),
      setLayoutViewportState: (vp) => { this.layoutViewport = vp; },
      setPrintPreviewState: (en) => { this.printPreview = en; },
      setConfigLoadRenderActive: (active) => this.mountController.setConfigLoadRenderActive(active),
      seedWidgetStates: (cfg) => seedBookmarkWidgetStates(cfg, this.widgetStates),
      getBookmarks: () => this.getBookmarks(),
      getActiveBookmarkId: () => this.getActiveBookmarkId(),
      getParameterValues: () => this.getParameterValues(),
      resetSaveBaseline: (revision) => this.saveCoordinator.resetForLoad(revision),
      closeExplainForLoad: () => this.explainController.resetForLoad(),
      emitLoadChange: (config) => {
        this.suppressNextDirtyMark = true;
        try {
          this.events.emit('change', { config });
        } finally {
          this.suppressNextDirtyMark = false;
        }
      },
      announce: (message) => this.mountController.announce(message),
      onDrillThrough: this.onDrillThrough,
      onBookmarkChange: this.onBookmarkChange,
      onParameterChange: this.onParameterChange,
    };
  }

  private getBookmarksDeps(): DeckBookmarksDeps {
    return {
      getConfig: () => this.store.getConfig(),
      getActivePageId: () => this.getActivePageId(),
      getSelectedWidgetId: () => this.store.getState().selectedWidgetId,
      getParameterValues: () => this.getParameterValues(),
      getBookmarks: () => this.getBookmarks(),
      getActiveBookmarkId: () => this.getActiveBookmarkId(),
      getWidgetStatesMap: () => this.widgetStates,
      getMountedWidgets: () => this.mountController.getMountedWidgets(),
      closeBookmarkForm: () => this.mountController.setBookmarkFormOpen(false),
      setBookmarksStore: (bookmarks, activeId) => this.store.setBookmarks(bookmarks, activeId),
      applyBookmarkStoreState: (pageId, filters, bookmarkId, parameterValues) =>
        this.store.applyBookmarkState(pageId, filters, bookmarkId, parameterValues),
      clearNavigationStack: () => { this.navigationStack = []; },
      emitBookmarkChange: (bmEvent) => {
        this.events.emit('bookmarkChange', bmEvent);
        this.onBookmarkChange?.(bmEvent);
      },
      emitWidgetSelect: (widgetId) => this.events.emit('widgetSelect', { widgetId }),
      emitFilterChange: (filters) => this.events.emit('filterChange', { filters }),
      emitParameterChange: (values) => {
        const paramPayload = { values };
        this.events.emit('parameterChange', paramPayload);
        this.onParameterChange?.(paramPayload);
      },
      emitNavigationChange: (stack, activePageId) => this.events.emit('navigationChange', { stack, activePageId }),
      emitChange: () => this.events.emit('change', { config: this.store.getConfig() }),
      announce: (message) => this.mountController.announce(message),
    };
  }

  private getNavigationDeps(): DeckNavigationDeps {
    return {
      getConfig: () => this.store.getConfig(),
      getActivePageId: () => this.getActivePageId(),
      getSelectedWidgetId: () => this.store.getState().selectedWidgetId,
      getNavigationStack: () => this.getNavigationStack(),
      popNavigationEntry: () => this.navigationStack.pop(),
      clearNavigationStack: () => { this.navigationStack = []; },
      peekFirstNavigationEntry: () => this.navigationStack[0],
      setActivePageStore: (pageId, filters) => this.store.setActivePage(pageId, filters),
      getDrillBarEl: () => this.mountController.getDrillBarEl(),
      getPageTabsEl: () => this.mountController.getPageTabsEl(),
      getMountedWidgets: () => this.mountController.getMountedWidgets(),
      emitWidgetSelect: (widgetId) => this.events.emit('widgetSelect', { widgetId }),
      emitFilterChange: (filters) => this.events.emit('filterChange', { filters }),
      emitNavigationChange: (stack, activePageId) => this.events.emit('navigationChange', { stack, activePageId }),
      emitChange: () => this.events.emit('change', { config: this.store.getConfig() }),
      announce: (message) => this.mountController.announce(message),
    };
  }

  private getActionExecutionDeps(): ActionExecutionDeps {
    return {
      getConfig: () => this.store.getConfig(),
      getActivePageId: () => this.getActivePageId(),
      getSelectedWidgetId: () => this.store.getState().selectedWidgetId,
      getNavigationStack: () => this.getNavigationStack(),
      pushNavigationEntry: (entry) => this.navigationStack.push(entry),
      setFilters: (filters) => this.setFilters(filters),
      setActivePageWithFilters: (pageId, filters) => this.store.setActivePage(pageId, filters),
      emitWidgetSelect: (widgetId) => this.events.emit('widgetSelect', { widgetId }),
      emitFilterChange: (filters) => this.events.emit('filterChange', { filters }),
      emitNavigationChange: (activePageId) =>
        this.events.emit('navigationChange', { stack: this.getNavigationStack(), activePageId }),
      emitChange: () => this.events.emit('change', { config: this.store.getConfig() }),
      emitActionExecuted: (execEvent) => {
        this.events.emit('actionExecuted', execEvent);
        this.onActionExecuted?.(execEvent);
      },
      announce: (message) => this.mountController.announce(message),
    };
  }
}

/** @deprecated Use `Deck` instead. */
export { Deck as PallattuDeck };
