import { defaultTableMessages, type ResolvedTableMessages } from './messages.js';
import type {
  TableColumn,
  TableColumnFilter,
  TableFilterExpression,
  TablePivotConfig,
  TableRemoteExportFormat,
  TableRemoteExportPayload,
  TableRemoteExportScope,
  TableSelectionDescriptor,
  TableSort,
} from './types.js';

function cloneSerializable<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') return value;
  return structuredClone(value);
}

/**
 * Builds an immutable, credential-free remote export request snapshot from active
 * table metadata without triggering block fetches in the grid.
 */
export function buildRemoteExportRequestPayload(params: {
  format: TableRemoteExportFormat;
  scope: TableRemoteExportScope;
  filename?: string;
  searchQuery: string;
  columnFilters: ReadonlyMap<string, TableColumnFilter>;
  filterExpression: TableFilterExpression | null;
  sorts: TableSort[];
  groupBy: string | string[] | undefined;
  pivot: TablePivotConfig | null;
  visibleColumns: TableColumn[];
  selection: TableSelectionDescriptor;
  excludedRowKeys: Iterable<string>;
  totalMatchingRows: number | null;
}): TableRemoteExportPayload {
  const filters: Record<string, TableColumnFilter> = {};
  for (const [k, v] of params.columnFilters.entries()) {
    filters[k] = cloneSerializable(v);
  }
  const selection = cloneSerializable(params.selection);
  const excluded = Array.from(params.excludedRowKeys);

  return {
    format: params.format,
    scope: params.scope,
    ...(params.filename ? { filename: params.filename } : {}),
    searchQuery: params.searchQuery,
    columnFilters: filters,
    filterExpression: cloneSerializable(params.filterExpression),
    sorts: params.sorts.map((s) => ({ ...s })),
    groupBy: Array.isArray(params.groupBy) ? [...params.groupBy] : params.groupBy,
    pivot: cloneSerializable(params.pivot),
    visibleColumns: params.visibleColumns.map((col) => ({
      key: col.key,
      label: col.label ?? col.key,
    })),
    selection,
    excludedRowKeys: excluded,
    totalMatchingRows: params.totalMatchingRows,
  };
}

export function formatRemoteExportScopeSummary(
  payload: TableRemoteExportPayload,
  messages: ResolvedTableMessages = defaultTableMessages,
  locale?: string
): string {
  const parts: string[] = [payload.format.toUpperCase()];
  if (payload.scope === 'selected') {
    const countText = payload.selection.selectedCount.toLocaleString(locale);
    parts.push(messages.remoteExportScopeSelected(countText));
  } else if (payload.scope === 'filtered') {
    const countText =
      payload.totalMatchingRows !== null ? payload.totalMatchingRows.toLocaleString(locale) : '?';
    parts.push(messages.remoteExportScopeFiltered(countText));
  } else {
    const countText =
      payload.totalMatchingRows !== null ? payload.totalMatchingRows.toLocaleString(locale) : '';
    parts.push(messages.remoteExportScopeAll(countText));
  }

  if (payload.excludedRowKeys.length > 0) {
    parts.push(messages.remoteExportExcludedSuffix(payload.excludedRowKeys.length.toLocaleString(locale)));
  }
  parts.push(messages.remoteExportColumnsCount(payload.visibleColumns.length.toLocaleString(locale)));
  return parts.join(' | ');
}
