import { cloneConfig, validateDeckConfig } from './config.js';
import { isWidgetOnPage, pruneWidgetDependencies, resolveEffectivePageId } from './deck-dependency-ops.js';
import type {
  DeckActionConfig,
  DeckBookmarkConfig,
  DeckConfig,
  DeckMode,
  DeckNarrowLayoutItem,
  DeckPaginationConfig,
  DeckParameterConfig,
  DeckParameterValue,
  DeckSectionConfig,
  FilterControlConfig,
  FilterRule,
  GridPosition,
  SavedMetricQuestion,
  WidgetConfig,
} from './types.js';

export interface StoreListener {
  (state: DeckState): void;
}

export interface DeckState {
  config: DeckConfig;
  mode: DeckMode;
  selectedWidgetId: string | null;
}

interface HistoryEntry {
  before: DeckConfig;
  after: DeckConfig;
  changedFilters: boolean;
  changedParameterValues: boolean;
  changedActivePageId: boolean;
}

function areConfigValuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!areConfigValuesEqual(a[i], b[i])) return false;
    }
    return true;
  }
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA);
  const keysB = Object.keys(objB);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(objB, key)) return false;
    if (!areConfigValuesEqual(objA[key], objB[key])) return false;
  }
  return true;
}

export class DeckStore {
  private state: DeckState;
  private past: HistoryEntry[] = [];
  private future: HistoryEntry[] = [];
  private listeners = new Set<StoreListener>();
  private maxHistory: number;
  private acceptedRevision: number | undefined;
  private loadGeneration = 0;
  private editGeneration = 0;

  constructor(initialConfig: DeckConfig, mode: DeckMode = 'view', maxHistory = 50) {
    const cloned = cloneConfig(initialConfig);
    this.state = {
      config: cloned,
      mode,
      selectedWidgetId: null,
    };
    this.acceptedRevision = cloned.revision;
    this.maxHistory = Math.max(1, maxHistory);
  }

  getAuthoringStateToken(): string {
    return `${this.state.config.id}:${this.loadGeneration}:${this.editGeneration}`;
  }

  setRevision(revision: number): void {
    this.acceptedRevision = revision;
    this.state = {
      ...this.state,
      config: {
        ...this.state.config,
        revision,
      },
    };
  }

  getState(): DeckState {
    return {
      config: cloneConfig(this.state.config),
      mode: this.state.mode,
      selectedWidgetId: this.state.selectedWidgetId,
    };
  }

  getConfig(): DeckConfig {
    return cloneConfig(this.state.config);
  }

  getMode(): DeckMode {
    return this.state.mode;
  }

  getSelectedWidgetId(): string | null {
    return this.state.selectedWidgetId;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setMode(mode: DeckMode): void {
    if (this.state.mode === mode) return;
    this.state = {
      ...this.state,
      mode,
      selectedWidgetId: mode === 'view' ? null : this.state.selectedWidgetId,
    };
    this.notify();
  }

  selectWidget(widgetId: string | null): void {
    if (this.state.selectedWidgetId === widgetId) return;
    this.state = {
      ...this.state,
      selectedWidgetId: widgetId,
    };
    this.notify();
  }

  replaceConfig(nextConfig: DeckConfig, recordHistory = false): void {
    const before = cloneConfig(this.state.config);
    const cloned = cloneConfig(nextConfig);
    if (recordHistory) {
      this.applyRevisionFloor(cloned);
      this.recordHistory(before, cloned);
    } else {
      this.past = [];
      this.future = [];
      this.acceptedRevision = cloned.revision;
      this.loadGeneration += 1;
    }
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: cloned,
      selectedWidgetId: null,
    };
    this.notify();
  }

  addWidget(widget: WidgetConfig): WidgetConfig {
    if (this.state.config.widgets.some((w) => w.id === widget.id)) {
      throw new Error(`Widget with id "${widget.id}" already exists.`);
    }
    const before = cloneConfig(this.state.config);
    const copy = cloneConfig(widget);
    const after: DeckConfig = {
      ...this.state.config,
      widgets: [...this.state.config.widgets, copy],
    };
    const check = validateDeckConfig(after);
    if (!check.valid) {
      throw new Error(`Invalid widget: ${check.errors.join(' ')}`);
    }
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
    return cloneConfig(copy);
  }

  updateWidget(widgetId: string, patch: Partial<Omit<WidgetConfig, 'id'>>): WidgetConfig {
    const index = this.state.config.widgets.findIndex((w) => w.id === widgetId);
    if (index === -1) {
      throw new Error(`Widget with id "${widgetId}" not found.`);
    }
    const before = cloneConfig(this.state.config);
    const current = this.state.config.widgets[index]!;
    const hasPositionPatch = patch.position !== undefined;
    const isPlainPosition =
      patch.position !== null &&
      typeof patch.position === 'object' &&
      !Array.isArray(patch.position);
    const nextPosition: WidgetConfig['position'] = hasPositionPatch
      ? isPlainPosition
        ? { ...current.position, ...patch.position }
        : (patch.position as WidgetConfig['position'])
      : current.position;
    const hasOptionsPatch = patch.options !== undefined;
    const isPlainOptions =
      patch.options !== null &&
      typeof patch.options === 'object' &&
      !Array.isArray(patch.options);
    const nextOptions: WidgetConfig['options'] = hasOptionsPatch
      ? isPlainOptions
        ? { ...(current.options ?? {}), ...patch.options }
        : (patch.options as WidgetConfig['options'])
      : current.options;
    const updated: WidgetConfig = cloneConfig({
      ...current,
      ...patch,
      id: current.id,
      position: nextPosition,
      options: nextOptions,
    });
    const nextWidgets = [...this.state.config.widgets];
    nextWidgets[index] = updated;
    const after: DeckConfig = {
      ...this.state.config,
      widgets: nextWidgets,
    };
    const check = validateDeckConfig(after);
    if (!check.valid) {
      throw new Error(`Invalid widget update: ${check.errors.join(' ')}`);
    }
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
    return cloneConfig(updated);
  }

  removeWidget(widgetId: string): boolean {
    const exists = this.state.config.widgets.some((w) => w.id === widgetId);
    if (!exists) return false;
    const before = cloneConfig(this.state.config);
    const deps = pruneWidgetDependencies(this.state.config, new Set([widgetId]));
    const after: DeckConfig = {
      ...this.state.config,
      widgets: this.state.config.widgets.filter((w) => w.id !== widgetId),
      filters: deps.filters,
      ...(deps.actions !== undefined ? { actions: deps.actions } : {}),
      ...(deps.comments !== undefined ? { comments: deps.comments } : {}),
      ...(deps.narrowLayout !== undefined ? { narrowLayout: deps.narrowLayout } : {}),
      ...(deps.bookmarks !== undefined ? { bookmarks: deps.bookmarks } : {}),
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      selectedWidgetId:
        this.state.selectedWidgetId === widgetId ? null : this.state.selectedWidgetId,
      config: after,
    };
    this.notify();
    return true;
  }

  updateWidgetPositions(positions: Record<string, Partial<GridPosition>>): void {
    const ids = Object.keys(positions);
    if (ids.length === 0) return;

    let anyChanged = false;
    const nextWidgets = this.state.config.widgets.map((widget) => {
      const patch = positions[widget.id];
      if (!patch) return widget;
      const nextPos: GridPosition = {
        ...widget.position,
        ...patch,
      };
      if (
        nextPos.x !== widget.position.x ||
        nextPos.y !== widget.position.y ||
        nextPos.w !== widget.position.w ||
        nextPos.h !== widget.position.h
      ) {
        anyChanged = true;
        return cloneConfig({ ...widget, position: nextPos });
      }
      return widget;
    });

    if (!anyChanged) return;

    const before = cloneConfig(this.state.config);
    const after: DeckConfig = {
      ...this.state.config,
      widgets: nextWidgets,
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
  }

  setTheme(theme: DeckConfig['theme']): void {
    if (this.state.config.theme === theme) return;
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: {
        ...this.state.config,
        theme,
      },
    };
    this.notify();
  }

  setThemeTokens(themeTokens: DeckConfig['themeTokens']): void {
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: {
        ...this.state.config,
        ...(themeTokens ? { themeTokens: cloneConfig(themeTokens) } : { themeTokens: undefined }),
      },
    };
    this.notify();
  }

  setDensity(density: DeckConfig['density']): void {
    if (this.state.config.density === density) return;
    const nextConfig: DeckConfig = { ...this.state.config };
    if (density === undefined) {
      delete nextConfig.density;
    } else {
      nextConfig.density = density;
    }
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: nextConfig,
    };
    this.notify();
  }

  applyConfigSnapshot(nextConfig: DeckConfig): void {
    const before = cloneConfig(this.state.config);
    const after = cloneConfig(nextConfig);
    this.applyRevisionFloor(after);
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
      selectedWidgetId: null,
    };
    this.notify();
  }

  addRelationship(relationship: NonNullable<DeckConfig['relationships']>[number]): void {
    const before = cloneConfig(this.state.config);
    const existing = this.state.config.relationships ?? [];
    const after: DeckConfig = {
      ...this.state.config,
      relationships: [
        ...existing.filter((r) => r.id !== relationship.id),
        cloneConfig(relationship),
      ],
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
  }

  addComment(comment: NonNullable<DeckConfig['comments']>[number]): void {
    const existing = this.state.config.comments ?? [];
    if (existing.some((c) => c.id === comment.id)) {
      throw new Error(`Comment with id "${comment.id}" already exists.`);
    }
    const before = cloneConfig(this.state.config);
    const after: DeckConfig = {
      ...this.state.config,
      comments: [...existing, cloneConfig(comment)],
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
  }

  resolveComment(commentId: string, resolved = true): boolean {
    const existing = this.state.config.comments ?? [];
    if (!existing.some((c) => c.id === commentId)) return false;
    const before = cloneConfig(this.state.config);
    const after: DeckConfig = {
      ...this.state.config,
      comments: existing.map((c) => (c.id === commentId ? { ...c, resolved } : c)),
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
    return true;
  }

  removeComment(commentId: string): boolean {
    const existing = this.state.config.comments ?? [];
    const next = existing.filter((c) => c.id !== commentId);
    if (next.length === existing.length) return false;
    const before = cloneConfig(this.state.config);
    const after: DeckConfig = {
      ...this.state.config,
      comments: next,
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
    return true;
  }

  setFilters(filters: FilterRule[]): void {
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: {
        ...this.state.config,
        filters: cloneConfig(filters),
      },
    };
    this.notify();
  }

  setParameterValues(values: Record<string, DeckParameterValue>): void {
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: {
        ...this.state.config,
        parameterValues: cloneConfig(values),
      },
    };
    this.notify();
  }

  addParameter(param: DeckParameterConfig): void {
    const before = cloneConfig(this.state.config);
    const existing = this.state.config.parameters ?? [];
    const nextParams = [
      ...existing.filter((p) => p.id !== param.id),
      cloneConfig(param),
    ];
    const nextValues = { ...(this.state.config.parameterValues ?? {}) };
    if (nextValues[param.id] === undefined) {
      nextValues[param.id] = param.defaultValue;
    }
    const after: DeckConfig = {
      ...this.state.config,
      parameters: nextParams,
      parameterValues: nextValues,
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
  }

  removeParameter(paramId: string): boolean {
    const existing = this.state.config.parameters ?? [];
    const nextParams = existing.filter((p) => p.id !== paramId);
    if (nextParams.length === existing.length) return false;
    const before = cloneConfig(this.state.config);
    const nextValues = { ...(this.state.config.parameterValues ?? {}) };
    delete nextValues[paramId];
    const after: DeckConfig = {
      ...this.state.config,
      parameters: nextParams,
      parameterValues: nextValues,
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
    return true;
  }

  addSection(section: DeckSectionConfig): void {
    const before = cloneConfig(this.state.config);
    const existing = this.state.config.sections ?? [];
    const after: DeckConfig = {
      ...this.state.config,
      sections: [...existing.filter((s) => s.id !== section.id), cloneConfig(section)],
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
  }

  updateSection(
    sectionId: string,
    patch: Partial<Omit<DeckSectionConfig, 'id'>>
  ): DeckSectionConfig | null {
    const existing = this.state.config.sections ?? [];
    const idx = existing.findIndex((s) => s.id === sectionId);
    if (idx === -1) return null;
    const before = cloneConfig(this.state.config);
    const updated: DeckSectionConfig = cloneConfig({
      ...existing[idx]!,
      ...patch,
      id: sectionId,
    });
    const next = [...existing];
    next[idx] = updated;
    const after: DeckConfig = {
      ...this.state.config,
      sections: next,
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
    return cloneConfig(updated);
  }

  removeSection(sectionId: string): boolean {
    const existing = this.state.config.sections ?? [];
    const nextSections = existing.filter((s) => s.id !== sectionId);
    if (nextSections.length === existing.length) return false;
    const before = cloneConfig(this.state.config);
    const nextWidgets = this.state.config.widgets.map((w) =>
      w.sectionId === sectionId ? { ...w, sectionId: undefined } : w
    );
    const after: DeckConfig = {
      ...this.state.config,
      sections: nextSections,
      widgets: nextWidgets,
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
    return true;
  }

  toggleSectionCollapsed(sectionId: string): boolean {
    const existing = this.state.config.sections ?? [];
    const idx = existing.findIndex((s) => s.id === sectionId);
    if (idx === -1) return false;
    const next = [...existing];
    next[idx] = { ...existing[idx]!, collapsed: !existing[idx]!.collapsed };
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: {
        ...this.state.config,
        sections: next,
      },
    };
    this.notify();
    return true;
  }

  setNarrowLayout(items: DeckNarrowLayoutItem[]): void {
    const before = cloneConfig(this.state.config);
    const after: DeckConfig = {
      ...this.state.config,
      narrowLayout: cloneConfig(items),
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
  }

  setPagination(pagination: DeckPaginationConfig | undefined): void {
    const before = cloneConfig(this.state.config);
    const after: DeckConfig = {
      ...this.state.config,
      ...(pagination ? { pagination: cloneConfig(pagination) } : { pagination: undefined }),
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
  }

  setActivePage(pageId: string, filters?: FilterRule[]): void {
    const nextConfig: DeckConfig = {
      ...this.state.config,
      ...(pageId ? { activePageId: pageId } : {}),
      ...(filters !== undefined ? { filters: cloneConfig(filters) } : {}),
    };
    const destPageId =
      nextConfig.pages && nextConfig.pages.length > 0
        ? (nextConfig.activePageId &&
            nextConfig.pages.some((p) => p.id === nextConfig.activePageId)
            ? nextConfig.activePageId
            : nextConfig.pages[0]!.id)
        : null;
    const nextSelected =
      this.state.selectedWidgetId &&
      isWidgetOnPage(nextConfig, this.state.selectedWidgetId, destPageId)
        ? this.state.selectedWidgetId
        : null;
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      selectedWidgetId: nextSelected,
      config: nextConfig,
    };
    this.notify();
  }

  addAction(action: DeckActionConfig): void {
    const before = cloneConfig(this.state.config);
    const existing = this.state.config.actions ?? [];
    const after: DeckConfig = {
      ...this.state.config,
      actions: [...existing.filter((a) => a.id !== action.id), cloneConfig(action)],
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
  }

  removeAction(actionId: string): boolean {
    const existing = this.state.config.actions ?? [];
    const next = existing.filter((a) => a.id !== actionId);
    if (next.length === existing.length) return false;
    const before = cloneConfig(this.state.config);
    const after: DeckConfig = {
      ...this.state.config,
      actions: next,
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
    return true;
  }

  setBookmarks(bookmarks: DeckBookmarkConfig[], activeBookmarkId?: string): void {
    const before = cloneConfig(this.state.config);
    const after: DeckConfig = {
      ...this.state.config,
      bookmarks: cloneConfig(bookmarks),
      ...(activeBookmarkId ? { activeBookmarkId } : { activeBookmarkId: undefined }),
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
  }

  clearActiveBookmark(): boolean {
    if (this.state.config.activeBookmarkId === undefined) return false;
    const nextConfig: DeckConfig = { ...this.state.config };
    delete nextConfig.activeBookmarkId;
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: nextConfig,
    };
    this.notify();
    return true;
  }

  saveQuestion(question: SavedMetricQuestion): void {
    const before = cloneConfig(this.state.config);
    const existing = this.state.config.savedQuestions ?? [];
    const next = [
      ...existing.filter((q) => q.id !== question.id),
      cloneConfig(question),
    ];
    const after: DeckConfig = {
      ...this.state.config,
      savedQuestions: next,
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
  }

  applyBookmarkState(
    activePageId: string | null,
    filters: FilterRule[],
    activeBookmarkId: string | undefined,
    parameterValues?: Record<string, DeckParameterValue> | null
  ): void {
    const nextConfig: DeckConfig = {
      ...this.state.config,
      ...(activePageId !== null ? { activePageId } : {}),
      filters: cloneConfig(filters),
      ...(parameterValues !== undefined && parameterValues !== null
        ? { parameterValues: cloneConfig(parameterValues) }
        : {}),
      ...(activeBookmarkId ? { activeBookmarkId } : { activeBookmarkId: undefined }),
    };
    const destPageId =
      nextConfig.pages && nextConfig.pages.length > 0
        ? (nextConfig.activePageId &&
            nextConfig.pages.some((p) => p.id === nextConfig.activePageId)
            ? nextConfig.activePageId
            : nextConfig.pages[0]!.id)
        : null;
    const nextSelected =
      this.state.selectedWidgetId &&
      isWidgetOnPage(nextConfig, this.state.selectedWidgetId, destPageId)
        ? this.state.selectedWidgetId
        : null;
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      selectedWidgetId: nextSelected,
      config: nextConfig,
    };
    this.notify();
  }

  addFilterControl(control: FilterControlConfig): void {
    const before = cloneConfig(this.state.config);
    const existing = this.state.config.filterControls ?? [];
    const after: DeckConfig = {
      ...this.state.config,
      filterControls: [...existing, cloneConfig(control)],
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
  }

  removeFilterControl(controlId: string): boolean {
    const existing = this.state.config.filterControls ?? [];
    const next = existing.filter((c) => c.id !== controlId);
    if (next.length === existing.length) return false;
    const before = cloneConfig(this.state.config);
    const after: DeckConfig = {
      ...this.state.config,
      filterControls: next,
      filters: this.state.config.filters.filter((f) => f.id !== controlId),
    };
    this.recordHistory(before, after);
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: after,
    };
    this.notify();
    return true;
  }

  undo(): boolean {
    const entry = this.past.pop();
    if (!entry) return false;
    this.future.push(entry);
    const nextConfig = this.mergeViewerStateOnHistoryStep(
      this.state.config,
      entry.before,
      entry,
      'undo'
    );
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: nextConfig,
      selectedWidgetId: this.reconcileSelectedWidgetId(nextConfig, this.state.selectedWidgetId),
    };
    this.notify();
    return true;
  }

  redo(): boolean {
    const entry = this.future.pop();
    if (!entry) return false;
    this.past.push(entry);
    const nextConfig = this.mergeViewerStateOnHistoryStep(
      this.state.config,
      entry.after,
      entry,
      'redo'
    );
    this.editGeneration += 1;
    this.state = {
      ...this.state,
      config: nextConfig,
      selectedWidgetId: this.reconcileSelectedWidgetId(nextConfig, this.state.selectedWidgetId),
    };
    this.notify();
    return true;
  }

  private reconcileSelectedWidgetId(
    config: DeckConfig,
    selectedWidgetId: string | null
  ): string | null {
    if (!selectedWidgetId) return null;
    const activePageId = resolveEffectivePageId(config, config.activePageId ?? null);
    return isWidgetOnPage(config, selectedWidgetId, activePageId) ? selectedWidgetId : null;
  }

  private applyRevisionFloor(config: DeckConfig): void {
    if (this.acceptedRevision !== undefined) {
      config.revision = Math.max(this.acceptedRevision, config.revision ?? 0);
    }
  }

  private recordHistory(before: DeckConfig, after: DeckConfig): void {
    this.past.push({
      before: cloneConfig(before),
      after: cloneConfig(after),
      changedFilters: !areConfigValuesEqual(before.filters, after.filters),
      changedParameterValues: !areConfigValuesEqual(
        before.parameterValues,
        after.parameterValues
      ),
      changedActivePageId: before.activePageId !== after.activePageId,
    });
    if (this.past.length > this.maxHistory) {
      this.past.shift();
    }
    this.future = [];
  }

  private mergeViewerStateOnHistoryStep(
    current: DeckConfig,
    target: DeckConfig,
    entry: HistoryEntry,
    direction: 'undo' | 'redo'
  ): DeckConfig {
    const next = cloneConfig(target);
    next.filters = entry.changedFilters
      ? cloneConfig(target.filters)
      : cloneConfig(current.filters);

    if (!entry.changedParameterValues) {
      if (current.parameterValues !== undefined) {
        next.parameterValues = cloneConfig(current.parameterValues);
      } else {
        delete next.parameterValues;
      }
    } else {
      const mergedParams: Record<string, DeckParameterValue> = cloneConfig(
        current.parameterValues ?? {}
      );
      const beforeParams = entry.before.parameterValues ?? {};
      const afterParams = entry.after.parameterValues ?? {};
      const targetParams = target.parameterValues ?? {};
      const allKeys = new Set([...Object.keys(beforeParams), ...Object.keys(afterParams)]);
      for (const key of allKeys) {
        if (!areConfigValuesEqual(beforeParams[key], afterParams[key])) {
          if (Object.prototype.hasOwnProperty.call(targetParams, key)) {
            mergedParams[key] = cloneConfig(targetParams[key]!);
          } else {
            delete mergedParams[key];
          }
        }
      }
      if (Object.keys(mergedParams).length > 0 || target.parameterValues !== undefined) {
        next.parameterValues = mergedParams;
      } else {
        delete next.parameterValues;
      }
    }

    const fromConfig = direction === 'undo' ? entry.after : entry.before;
    if (target.pages && target.pages.length > 0) {
      const currentPageExists = Boolean(
        current.activePageId && target.pages.some((p) => p.id === current.activePageId)
      );
      if (
        currentPageExists &&
        (!entry.changedActivePageId || current.activePageId !== fromConfig.activePageId)
      ) {
        next.activePageId = current.activePageId;
      } else {
        next.activePageId = target.activePageId;
      }
    } else {
      next.activePageId = target.activePageId;
    }

    this.applyRevisionFloor(next);
    return next;
  }

  private notify(): void {
    const snapshot = this.getState();
    for (const listener of [...this.listeners]) {
      listener(snapshot);
    }
  }
}
