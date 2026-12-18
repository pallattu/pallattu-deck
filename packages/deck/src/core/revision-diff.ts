import { parseDeckConfig, serializeDeckConfig } from './config.js';
import type {
  DeckConfig,
  DeckParameterConfig,
  DeckParameterValue,
  FilterControlConfig,
  FilterRule,
  WidgetConfig,
} from './types.js';

export interface DeckJsonDiffEntryLike {
  id: string;
  path: string;
  segments: Array<string | number>;
  status: 'added' | 'removed' | 'modified';
  oldValue?: unknown;
  newValue?: unknown;
}

export interface DeckJsonDiffSummaryLike {
  added: number;
  removed: number;
  modified: number;
  unchanged: number;
  totalChanges: number;
}

export interface DeckJsonDiffResultLike {
  schemaVersion: 1;
  kind: 'json';
  entries: DeckJsonDiffEntryLike[];
  summary: DeckJsonDiffSummaryLike;
}

/** Structural contract matching `diffJson` from `@pallattu/diff`. */
export type DeckJsonDiffer = (
  before: unknown,
  after: unknown,
  options?: { ignoreKeys?: readonly string[]; includeUnchanged?: boolean }
) => DeckJsonDiffResultLike;

export type DeckRevisionInput = DeckConfig | string;

export interface CompareDeckRevisionsOptions {
  /** Pass `diffJson` from `@pallattu/diff`. */
  diffJson: DeckJsonDiffer;
  /** Optional property names ignored during comparison (for example `['revision']`). */
  ignoreKeys?: readonly string[];
}

export interface DeckWidgetRevisionChange {
  widgetId: string;
  title: string;
  type: string;
  status: 'added' | 'removed' | 'modified';
  changedFields: string[];
  before?: WidgetConfig;
  after?: WidgetConfig;
  entries: DeckJsonDiffEntryLike[];
}

export interface DeckLayoutRevisionChange {
  kind: 'grid' | 'widget-position' | 'narrow-layout' | 'pages' | 'sections';
  status: 'added' | 'removed' | 'modified';
  label: string;
  widgetId?: string;
  before?: unknown;
  after?: unknown;
  entries: DeckJsonDiffEntryLike[];
}

export interface DeckFilterRevisionChange {
  kind: 'filter' | 'filter-control' | 'parameter' | 'parameter-value';
  status: 'added' | 'removed' | 'modified';
  id: string;
  field?: string;
  label: string;
  before?: unknown;
  after?: unknown;
  entries: DeckJsonDiffEntryLike[];
}

export interface DeckRevisionDiffSummary {
  totalChanges: number;
  widgets: { added: number; removed: number; modified: number };
  layout: { gridChanged: number; movedOrResized: number; structureChanged: number };
  filters: { added: number; removed: number; modified: number };
  metadataChanged: number;
}

export interface DeckRevisionDiffResult {
  before: DeckConfig;
  after: DeckConfig;
  hasChanges: boolean;
  summary: DeckRevisionDiffSummary;
  widgets: DeckWidgetRevisionChange[];
  layout: DeckLayoutRevisionChange[];
  filters: DeckFilterRevisionChange[];
  metadata: DeckJsonDiffEntryLike[];
  /** Canonical JsonDiffResult from `@pallattu/diff` ready for `new PallattuDiff(el, { diff })`. */
  jsonDiff: DeckJsonDiffResultLike;
}

type WidgetDefinitionSnapshot = Omit<WidgetConfig, 'position' | 'pageId' | 'sectionId' | 'pageBreakBefore'>;

interface WidgetPositionSnapshot {
  x: number;
  y: number;
  w: number;
  h: number;
  pageId?: string;
  sectionId?: string;
  pageBreakBefore?: boolean;
}

interface CanonicalRevisionSnapshot {
  metadata: Record<string, unknown>;
  layout: {
    grid: DeckConfig['layout'];
    widgetPositions: Record<string, WidgetPositionSnapshot>;
    narrowLayout: NonNullable<DeckConfig['narrowLayout']>;
    pages: NonNullable<DeckConfig['pages']>;
    sections: NonNullable<DeckConfig['sections']>;
  };
  widgets: Record<string, WidgetDefinitionSnapshot>;
  filters: {
    rules: Record<string, FilterRule>;
    controls: Record<string, FilterControlConfig>;
    parameters: Record<string, DeckParameterConfig>;
    parameterValues: Record<string, DeckParameterValue>;
  };
}

function buildFilterRuleKeyMap(rules: FilterRule[]): Record<string, FilterRule> {
  const keyed: Record<string, FilterRule> = {};
  const counts = new Map<string, number>();
  for (const rule of rules) {
    if (rule.id && rule.id.trim().length > 0 && !(rule.id in keyed)) {
      keyed[rule.id] = rule;
      continue;
    }
    const base = `${rule.datasetId ?? '*'}:${rule.field}:${rule.operator}`;
    const nextIdx = (counts.get(base) ?? 0) + 1;
    counts.set(base, nextIdx);
    keyed[`${base}#${nextIdx}`] = rule;
  }
  return keyed;
}

function toCanonicalRevisionSnapshot(config: DeckConfig): CanonicalRevisionSnapshot {
  const widgets: Record<string, WidgetDefinitionSnapshot> = {};
  const widgetPositions: Record<string, WidgetPositionSnapshot> = {};

  for (const widget of config.widgets) {
    const {
      position,
      pageId,
      sectionId,
      pageBreakBefore,
      ...definition
    } = widget;
    widgets[widget.id] = definition;
    widgetPositions[widget.id] = {
      x: position.x,
      y: position.y,
      w: position.w,
      h: position.h,
      ...(pageId !== undefined ? { pageId } : {}),
      ...(sectionId !== undefined ? { sectionId } : {}),
      ...(pageBreakBefore !== undefined ? { pageBreakBefore } : {}),
    };
  }

  const controls: Record<string, FilterControlConfig> = {};
  for (const ctrl of config.filterControls ?? []) {
    controls[ctrl.id] = ctrl;
  }

  const parameters: Record<string, DeckParameterConfig> = {};
  for (const param of config.parameters ?? []) {
    parameters[param.id] = param;
  }

  const metadata: Record<string, unknown> = {
    version: config.version,
    id: config.id,
    title: config.title,
    theme: config.theme ?? 'light',
    ...(config.revision !== undefined ? { revision: config.revision } : {}),
    ...(config.activePageId !== undefined ? { activePageId: config.activePageId } : {}),
    ...(config.activeBookmarkId !== undefined ? { activeBookmarkId: config.activeBookmarkId } : {}),
    ...(config.density !== undefined ? { density: config.density } : {}),
    ...(config.dir !== undefined ? { dir: config.dir } : {}),
    ...(config.locale !== undefined ? { locale: config.locale } : {}),
    ...(config.themeTokens !== undefined ? { themeTokens: config.themeTokens } : {}),
    ...(config.pagination !== undefined ? { pagination: config.pagination } : {}),
    ...(config.actions !== undefined ? { actions: config.actions } : {}),
    ...(config.bookmarks !== undefined ? { bookmarks: config.bookmarks } : {}),
    ...(config.savedQuestions !== undefined ? { savedQuestions: config.savedQuestions } : {}),
    ...(config.relationships !== undefined ? { relationships: config.relationships } : {}),
    ...(config.comments !== undefined ? { comments: config.comments } : {}),
  };

  return {
    metadata,
    layout: {
      grid: config.layout,
      widgetPositions,
      narrowLayout: config.narrowLayout ?? [],
      pages: config.pages ?? [],
      sections: config.sections ?? [],
    },
    widgets,
    filters: {
      rules: buildFilterRuleKeyMap(config.filters ?? []),
      controls,
      parameters,
      parameterValues: config.parameterValues ?? {},
    },
  };
}

function resolveGroupStatus(entries: DeckJsonDiffEntryLike[]): 'added' | 'removed' | 'modified' {
  const statuses = new Set(entries.map((e) => e.status));
  if (statuses.size === 1) {
    const [only] = statuses;
    if (only === 'added' || only === 'removed' || only === 'modified') return only;
  }
  return 'modified';
}

function pushGroupedEntry(
  map: Map<string, DeckJsonDiffEntryLike[]>,
  key: string,
  entry: DeckJsonDiffEntryLike
): void {
  const existing = map.get(key);
  if (existing) {
    existing.push(entry);
  } else {
    map.set(key, [entry]);
  }
}

/**
 * Validates and normalizes an in-memory `DeckConfig` or serialized JSON string
 * using the supported `serializeDeckConfig` / `parseDeckConfig` contract.
 * Revision storage remains the responsibility of the host application.
 */
export function normalizeDeckRevisionSnapshot(input: DeckRevisionInput): DeckConfig {
  if (typeof input === 'string') {
    return parseDeckConfig(input);
  }
  return parseDeckConfig(serializeDeckConfig(input, false));
}

/**
 * Compares two supported serialized dashboard revisions with `@pallattu/diff`'s `diffJson`,
 * returning grouped changes across widgets, layout, filters, and dashboard metadata.
 */
export function compareDeckRevisions(
  beforeInput: DeckRevisionInput,
  afterInput: DeckRevisionInput,
  options: CompareDeckRevisionsOptions
): DeckRevisionDiffResult {
  if (typeof options?.diffJson !== 'function') {
    throw new Error('compareDeckRevisions requires options.diffJson from `@pallattu/diff`.');
  }

  const before = normalizeDeckRevisionSnapshot(beforeInput);
  const after = normalizeDeckRevisionSnapshot(afterInput);

  const canonicalBefore = toCanonicalRevisionSnapshot(before);
  const canonicalAfter = toCanonicalRevisionSnapshot(after);
  const jsonDiff = options.diffJson(canonicalBefore, canonicalAfter, {
    ...(options.ignoreKeys ? { ignoreKeys: options.ignoreKeys } : {}),
  });

  const beforeWidgetMap = new Map(before.widgets.map((w) => [w.id, w]));
  const afterWidgetMap = new Map(after.widgets.map((w) => [w.id, w]));

  const widgetEntries = new Map<string, DeckJsonDiffEntryLike[]>();
  const widgetPosEntries = new Map<string, DeckJsonDiffEntryLike[]>();
  const gridEntries: DeckJsonDiffEntryLike[] = [];
  const narrowEntries: DeckJsonDiffEntryLike[] = [];
  const pagesEntries: DeckJsonDiffEntryLike[] = [];
  const sectionsEntries: DeckJsonDiffEntryLike[] = [];
  const filterRuleEntries = new Map<string, DeckJsonDiffEntryLike[]>();
  const filterControlEntries = new Map<string, DeckJsonDiffEntryLike[]>();
  const paramEntries = new Map<string, DeckJsonDiffEntryLike[]>();
  const paramValueEntries = new Map<string, DeckJsonDiffEntryLike[]>();
  const metadata: DeckJsonDiffEntryLike[] = [];

  for (const entry of jsonDiff.entries) {
    const [root, sub, third] = entry.segments;
    if (root === 'widgets' && sub !== undefined) {
      pushGroupedEntry(widgetEntries, String(sub), entry);
    } else if (root === 'layout') {
      if (sub === 'grid') {
        gridEntries.push(entry);
      } else if (sub === 'widgetPositions' && third !== undefined) {
        const widgetId = String(third);
        // Only record position changes when the widget exists in both revisions
        if (beforeWidgetMap.has(widgetId) && afterWidgetMap.has(widgetId)) {
          pushGroupedEntry(widgetPosEntries, widgetId, entry);
        }
      } else if (sub === 'narrowLayout') {
        narrowEntries.push(entry);
      } else if (sub === 'pages') {
        pagesEntries.push(entry);
      } else if (sub === 'sections') {
        sectionsEntries.push(entry);
      }
    } else if (root === 'filters') {
      const key = third !== undefined ? String(third) : '__root__';
      if (sub === 'rules') {
        pushGroupedEntry(filterRuleEntries, key, entry);
      } else if (sub === 'controls') {
        pushGroupedEntry(filterControlEntries, key, entry);
      } else if (sub === 'parameters') {
        pushGroupedEntry(paramEntries, key, entry);
      } else if (sub === 'parameterValues') {
        pushGroupedEntry(paramValueEntries, key, entry);
      }
    } else if (root === 'metadata') {
      metadata.push(entry);
    }
  }

  const widgets: DeckWidgetRevisionChange[] = [];
  const widgetSummary = { added: 0, removed: 0, modified: 0 };
  for (const [widgetId, entries] of widgetEntries.entries()) {
    const beforeW = beforeWidgetMap.get(widgetId);
    const afterW = afterWidgetMap.get(widgetId);
    const status: 'added' | 'removed' | 'modified' =
      !beforeW && afterW ? 'added' : beforeW && !afterW ? 'removed' : 'modified';
    widgetSummary[status] += 1;

    const changedFields = Array.from(
      new Set(
        entries
          .map((e) => (e.segments[2] !== undefined ? String(e.segments[2]) : 'definition'))
          .filter(Boolean)
      )
    );

    widgets.push({
      widgetId,
      title: afterW?.title ?? beforeW?.title ?? widgetId,
      type: afterW?.type ?? beforeW?.type ?? 'unknown',
      status,
      changedFields,
      ...(beforeW ? { before: beforeW } : {}),
      ...(afterW ? { after: afterW } : {}),
      entries,
    });
  }

  const layout: DeckLayoutRevisionChange[] = [];
  const layoutSummary = { gridChanged: 0, movedOrResized: 0, structureChanged: 0 };
  if (gridEntries.length > 0) {
    layoutSummary.gridChanged += 1;
    layout.push({
      kind: 'grid',
      status: resolveGroupStatus(gridEntries),
      label: 'Grid settings (columns, rowHeight, gap)',
      before: before.layout,
      after: after.layout,
      entries: gridEntries,
    });
  }
  for (const [widgetId, entries] of widgetPosEntries.entries()) {
    const beforeW = beforeWidgetMap.get(widgetId);
    const afterW = afterWidgetMap.get(widgetId);
    layoutSummary.movedOrResized += 1;
    layout.push({
      kind: 'widget-position',
      status: 'modified',
      label: `Widget "${afterW?.title ?? beforeW?.title ?? widgetId}" layout`,
      widgetId,
      before: canonicalBefore.layout.widgetPositions[widgetId],
      after: canonicalAfter.layout.widgetPositions[widgetId],
      entries,
    });
  }
  for (const [kind, list, label, beforeVal, afterVal] of [
    ['narrow-layout', narrowEntries, 'Narrow layout overrides', before.narrowLayout, after.narrowLayout],
    ['pages', pagesEntries, 'Dashboard pages', before.pages, after.pages],
    ['sections', sectionsEntries, 'Page sections', before.sections, after.sections],
  ] as const) {
    if (list.length === 0) continue;
    layoutSummary.structureChanged += 1;
    layout.push({
      kind,
      status: resolveGroupStatus(list),
      label,
      before: beforeVal,
      after: afterVal,
      entries: list,
    });
  }

  const filters: DeckFilterRevisionChange[] = [];
  const filterSummary = { added: 0, removed: 0, modified: 0 };

  const addFilterGroup = (
    kind: DeckFilterRevisionChange['kind'],
    groupEntries: Map<string, DeckJsonDiffEntryLike[]>,
    beforeSource: Record<string, unknown>,
    afterSource: Record<string, unknown>,
    describe: (id: string, bVal: unknown, aVal: unknown) => { field?: string; label: string }
  ): void => {
    for (const [id, entries] of groupEntries.entries()) {
      const bVal = beforeSource[id];
      const aVal = afterSource[id];
      const status: 'added' | 'removed' | 'modified' =
        bVal === undefined && aVal !== undefined
          ? 'added'
          : bVal !== undefined && aVal === undefined
            ? 'removed'
            : resolveGroupStatus(entries);
      filterSummary[status] += 1;
      const meta = describe(id, bVal, aVal);
      filters.push({
        kind,
        status,
        id,
        ...(meta.field ? { field: meta.field } : {}),
        label: meta.label,
        ...(bVal !== undefined ? { before: bVal } : {}),
        ...(aVal !== undefined ? { after: aVal } : {}),
        entries,
      });
    }
  };

  addFilterGroup(
    'filter',
    filterRuleEntries,
    canonicalBefore.filters.rules,
    canonicalAfter.filters.rules,
    (id, bVal, aVal) => {
      const rule = (aVal ?? bVal) as FilterRule | undefined;
      return {
        field: rule?.field,
        label: rule ? `${rule.field} ${rule.operator}` : `Filter ${id}`,
      };
    }
  );
  addFilterGroup(
    'filter-control',
    filterControlEntries,
    canonicalBefore.filters.controls,
    canonicalAfter.filters.controls,
    (id, bVal, aVal) => {
      const ctrl = (aVal ?? bVal) as FilterControlConfig | undefined;
      return {
        field: ctrl?.field,
        label: ctrl?.label || ctrl?.field || `Filter control ${id}`,
      };
    }
  );
  addFilterGroup(
    'parameter',
    paramEntries,
    canonicalBefore.filters.parameters,
    canonicalAfter.filters.parameters,
    (id, bVal, aVal) => {
      const param = (aVal ?? bVal) as DeckParameterConfig | undefined;
      return { label: param?.label ? `Parameter "${param.label}"` : `Parameter ${id}` };
    }
  );
  addFilterGroup(
    'parameter-value',
    paramValueEntries,
    canonicalBefore.filters.parameterValues,
    canonicalAfter.filters.parameterValues,
    (id) => ({ label: `Parameter value "${id}"` })
  );

  const summary: DeckRevisionDiffSummary = {
    totalChanges:
      widgetSummary.added +
      widgetSummary.removed +
      widgetSummary.modified +
      layoutSummary.gridChanged +
      layoutSummary.movedOrResized +
      layoutSummary.structureChanged +
      filterSummary.added +
      filterSummary.removed +
      filterSummary.modified +
      metadata.length,
    widgets: widgetSummary,
    layout: layoutSummary,
    filters: filterSummary,
    metadataChanged: metadata.length,
  };

  return {
    before,
    after,
    hasChanges: summary.totalChanges > 0,
    summary,
    widgets,
    layout,
    filters,
    metadata,
    jsonDiff,
  };
}

/**
 * Formats a concise human-readable list of changes from `compareDeckRevisions()`.
 */
export function formatDeckRevisionSummary(result: DeckRevisionDiffResult): string[] {
  if (!result.hasChanges) {
    return ['No changes between revisions.'];
  }
  const lines: string[] = [];
  for (const w of result.widgets) {
    const detail = w.changedFields.length > 0 && w.status === 'modified'
      ? ` (${w.changedFields.join(', ')})`
      : '';
    lines.push(`Widget ${w.status}: "${w.title}" [${w.widgetId}]${detail}`);
  }
  for (const l of result.layout) {
    lines.push(`Layout ${l.status}: ${l.label}`);
  }
  for (const f of result.filters) {
    lines.push(`Filter ${f.status} (${f.kind}): ${f.label}`);
  }
  for (const m of result.metadata) {
    lines.push(`Metadata ${m.status}: ${m.path}`);
  }
  return lines;
}
