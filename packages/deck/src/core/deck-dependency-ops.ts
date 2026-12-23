import { cloneConfig } from './config.js';
import type {
  DeckActionConfig,
  DeckBookmarkConfig,
  DeckConfig,
  FilterRule,
  WidgetConfig,
} from './types.js';

/** Resolves the effective page ID for a widget or section, defaulting unassigned items to page 1. */
export function resolveEffectivePageId(
  config: DeckConfig,
  explicitPageId?: string | null
): string | null {
  if (!config.pages || config.pages.length === 0) return null;
  if (explicitPageId && config.pages.some((p) => p.id === explicitPageId)) {
    return explicitPageId;
  }
  return explicitPageId ?? config.pages[0]!.id;
}

/** Returns all widgets owned by the given page (treating unassigned widgets as page 1). */
export function getWidgetsOnPage(
  config: DeckConfig,
  pageId: string | null
): WidgetConfig[] {
  if (!pageId || !config.pages || config.pages.length === 0) {
    return config.widgets;
  }
  const firstPageId = config.pages[0]!.id;
  return config.widgets.filter((w) => (w.pageId ?? firstPageId) === pageId);
}

/** Checks whether a widget exists and belongs to the specified page. */
export function isWidgetOnPage(
  config: DeckConfig,
  widgetId: string,
  pageId: string | null
): boolean {
  const widget = config.widgets.find((w) => w.id === widgetId);
  if (!widget) return false;
  if (!pageId || !config.pages || config.pages.length === 0) return true;
  const firstPageId = config.pages[0]!.id;
  return (widget.pageId ?? firstPageId) === pageId;
}

function filterRuleBelongsToRemovedWidget(
  rule: FilterRule,
  removedWidgetIds: Set<string>
): boolean {
  if (rule.provenance?.sourceWidgetId && removedWidgetIds.has(rule.provenance.sourceWidgetId)) {
    return true;
  }
  if (rule.id) {
    for (const id of removedWidgetIds) {
      if (rule.id.startsWith(`drill:${id}:`) || rule.id.startsWith(`cross:${id}:`)) {
        return true;
      }
    }
  }
  return false;
}

function pruneFilterRulesForRemovedWidgets(
  filters: FilterRule[],
  removedWidgetIds: Set<string>
): FilterRule[] {
  const next: FilterRule[] = [];
  for (const rule of filters) {
    if (filterRuleBelongsToRemovedWidget(rule, removedWidgetIds)) {
      continue;
    }
    if (rule.targetWidgetIds && rule.targetWidgetIds.length > 0) {
      const remainingTargets = rule.targetWidgetIds.filter((id) => !removedWidgetIds.has(id));
      if (remainingTargets.length === 0 && rule.scope === 'widget') {
        continue;
      }
      if (remainingTargets.length !== rule.targetWidgetIds.length) {
        const cloned = cloneConfig(rule);
        if (remainingTargets.length > 0) {
          cloned.targetWidgetIds = remainingTargets;
        } else {
          delete cloned.targetWidgetIds;
        }
        next.push(cloned);
        continue;
      }
    }
    next.push(cloneConfig(rule));
  }
  return next;
}

function pruneActionsForRemovedWidgets(
  actions: DeckActionConfig[],
  removedWidgetIds: Set<string>
): DeckActionConfig[] {
  const next: DeckActionConfig[] = [];
  for (const action of actions) {
    if (removedWidgetIds.has(action.sourceWidgetId)) {
      continue;
    }
    if (action.targetWidgetIds && action.targetWidgetIds.length > 0) {
      const remainingTargets = action.targetWidgetIds.filter((id) => !removedWidgetIds.has(id));
      if (remainingTargets.length === 0 && action.filterScope === 'widget') {
        continue;
      }
      const cloned = cloneConfig(action);
      if (remainingTargets.length > 0) {
        cloned.targetWidgetIds = remainingTargets;
      } else {
        delete cloned.targetWidgetIds;
      }
      next.push(cloned);
      continue;
    }
    next.push(cloneConfig(action));
  }
  return next;
}

function pruneBookmarksForRemovedWidgets(
  bookmarks: DeckBookmarkConfig[],
  removedWidgetIds: Set<string>
): DeckBookmarkConfig[] {
  return bookmarks.map((bm) => {
    const cloned = cloneConfig(bm);
    cloned.filters = pruneFilterRulesForRemovedWidgets(cloned.filters, removedWidgetIds);
    if (cloned.widgetStates) {
      for (const id of removedWidgetIds) {
        delete cloned.widgetStates[id];
      }
    }
    return cloned;
  });
}

/** Removes all dependent references to the specified widget IDs across config sections. */
export function pruneWidgetDependencies(
  config: DeckConfig,
  removedWidgetIds: Set<string>
): Pick<DeckConfig, 'filters' | 'actions' | 'comments' | 'narrowLayout' | 'bookmarks'> {
  if (removedWidgetIds.size === 0) {
    return {
      filters: cloneConfig(config.filters),
      ...(config.actions !== undefined ? { actions: cloneConfig(config.actions) } : {}),
      ...(config.comments !== undefined ? { comments: cloneConfig(config.comments) } : {}),
      ...(config.narrowLayout !== undefined
        ? { narrowLayout: cloneConfig(config.narrowLayout) }
        : {}),
      ...(config.bookmarks !== undefined ? { bookmarks: cloneConfig(config.bookmarks) } : {}),
    };
  }

  const nextFilters = pruneFilterRulesForRemovedWidgets(config.filters, removedWidgetIds);
  const nextActions =
    config.actions !== undefined
      ? pruneActionsForRemovedWidgets(config.actions, removedWidgetIds)
      : undefined;
  const nextComments =
    config.comments !== undefined
      ? cloneConfig(config.comments.filter((c) => !removedWidgetIds.has(c.widgetId)))
      : undefined;
  const nextNarrowLayout =
    config.narrowLayout !== undefined
      ? config.narrowLayout
          .filter((item) => !removedWidgetIds.has(item.widgetId))
          .map((item, idx) => ({ ...cloneConfig(item), order: idx }))
      : undefined;
  const nextBookmarks =
    config.bookmarks !== undefined
      ? pruneBookmarksForRemovedWidgets(config.bookmarks, removedWidgetIds)
      : undefined;

  return {
    filters: nextFilters,
    ...(nextActions !== undefined ? { actions: nextActions } : {}),
    ...(nextComments !== undefined ? { comments: nextComments } : {}),
    ...(nextNarrowLayout !== undefined ? { narrowLayout: nextNarrowLayout } : {}),
    ...(nextBookmarks !== undefined ? { bookmarks: nextBookmarks } : {}),
  };
}

/**
 * Computes the next DeckConfig after removing a page and all widgets, sections,
 * actions, comments, filters, and bookmark state owned by that page.
 * Unassigned widgets and sections are owned by the first page prior to removal.
 */
export function computeConfigAfterPageRemoval(
  config: DeckConfig,
  pageId: string
): {
  nextConfig: DeckConfig;
  removedWidgetIds: string[];
  removedSectionIds: string[];
} | null {
  if (!config.pages || config.pages.length <= 1) return null;
  if (!config.pages.some((p) => p.id === pageId)) return null;

  const firstPageId = config.pages[0]!.id;
  const nextPages = config.pages.filter((p) => p.id !== pageId);
  const nextActivePageId =
    config.activePageId === pageId ? nextPages[0]!.id : config.activePageId;

  const removedWidgetIds = config.widgets
    .filter((w) => (w.pageId ?? firstPageId) === pageId)
    .map((w) => w.id);
  const removedWidgetSet = new Set(removedWidgetIds);

  const removedSectionIds = (config.sections ?? [])
    .filter((s) => (s.pageId ?? firstPageId) === pageId)
    .map((s) => s.id);
  const removedSectionSet = new Set(removedSectionIds);

  const nextWidgets = config.widgets
    .filter((w) => !removedWidgetSet.has(w.id))
    .map((w) => {
      const cloned = cloneConfig(w);
      if (cloned.sectionId && removedSectionSet.has(cloned.sectionId)) {
        delete cloned.sectionId;
      }
      return cloned;
    });

  const nextSections =
    config.sections !== undefined
      ? cloneConfig(config.sections.filter((s) => !removedSectionSet.has(s.id)))
      : undefined;

  const deps = pruneWidgetDependencies(config, removedWidgetSet);
  const nextActions =
    deps.actions !== undefined
      ? deps.actions.filter((a) => a.targetPageId !== pageId)
      : undefined;
  const nextBookmarks =
    deps.bookmarks !== undefined
      ? deps.bookmarks.map((bm) =>
          bm.activePageId === pageId ? { ...bm, activePageId: null } : bm
        )
      : undefined;

  const nextConfig: DeckConfig = {
    ...cloneConfig(config),
    pages: cloneConfig(nextPages),
    activePageId: nextActivePageId,
    widgets: nextWidgets,
    filters: deps.filters,
    ...(nextSections !== undefined ? { sections: nextSections } : {}),
    ...(nextActions !== undefined ? { actions: nextActions } : {}),
    ...(deps.comments !== undefined ? { comments: deps.comments } : {}),
    ...(deps.narrowLayout !== undefined ? { narrowLayout: deps.narrowLayout } : {}),
    ...(nextBookmarks !== undefined ? { bookmarks: nextBookmarks } : {}),
  };

  return {
    nextConfig,
    removedWidgetIds,
    removedSectionIds,
  };
}
