import { buildCalculatedColumns } from './calc-columns.js';
import { enforceColumnLocksOnOrder } from './column-groups.js';
import { fitViewportWidths, measureColumnWidths } from './column-sizing.js';
import { prepareConditionalFormatContext } from './conditional-format.js';
import { withTableLocale } from './format.js';
import { normalizePivotConfig } from './pivot-panel.js';
import { clampColumnWidth, resolveTableColumns } from './row-model.js';
import { renderTablePinnedRecords } from './table-overlays.js';
import {
  clearTableAllMatchingSelectionState,
  enforceTableSelectionRules,
  reconcileTableCellSelection,
} from './table-selection-find-coordinator.js';
import {
  canMoveTableRows,
  findTableDataRowByKey,
  getOrderedTableLocalRows,
  getTableColumnWidth,
  getTableDragColWidth,
  getTableLayoutPins,
  getTableSelectColWidth,
  getTableTotalWidth,
  getTableVisibleColumns,
  recomputeTableFlexWidths,
  type TableCoordinatorHooks,
  type TableRuntime,
} from './table-runtime.js';
import {
  buildTableStateSnapshot,
  computeDirectionalRowMove,
  computeTargetRowMove,
  mergeColumnOrderKeys,
  pruneRemovedColumnsFromState,
} from './table-state-helpers.js';
import { syncTableGridDimensions } from './table-view-coordinator.js';
import type {
  TableCalculatedColumn,
  TableColumnFilter,
  TableConditionalFormatRule,
  TableFilterExpression,
  TableOptions,
  TablePaginationInfo,
  TablePinPosition,
  TablePivotConfig,
  TableSort,
  TableState,
} from './types.js';

export function setTablePage(rt: TableRuntime, hooks: TableCoordinatorHooks, page: number): void {
  const info = hooks.getPaginationInfo();
  const clamped = Math.max(0, Math.min(Math.max(0, info.totalPages - 1), Math.floor(page)));
  if (clamped === rt.currentPage) return;
  rt.currentPage = clamped;
  rt.dom.scrollerEl.scrollTop = 0;
  hooks.rebuildDisplayRows();
  hooks.renderPagination();
  hooks.renderVisibleRows();
}

export function setTablePageSize(rt: TableRuntime, hooks: TableCoordinatorHooks, pageSize: number): void {
  const next = Math.max(1, Math.floor(pageSize));
  if (next === rt.pageSize) return;
  rt.pageSize = next;
  rt.currentPage = 0;
  rt.dom.scrollerEl.scrollTop = 0;
  hooks.rebuildDisplayRows();
  hooks.renderPagination();
  hooks.renderVisibleRows();
}

export function reconcileTablePaginationOptions(
  rt: TableRuntime,
  prevPagination: TableOptions['pagination'],
  nextPagination: TableOptions['pagination']
): void {
  if (!nextPagination) {
    rt.currentPage = 0;
    return;
  }
  if (nextPagination === true) {
    if (!prevPagination) rt.currentPage = 0;
    return;
  }
  const prevObj = typeof prevPagination === 'object' && prevPagination !== null ? prevPagination : null;
  const pageSizeChanged =
    typeof nextPagination.pageSize === 'number' &&
    nextPagination.pageSize > 0 &&
    (!prevPagination || nextPagination.pageSize !== prevObj?.pageSize);
  if (pageSizeChanged) {
    rt.pageSize = Math.floor(nextPagination.pageSize!);
    if (nextPagination.currentPage === undefined) rt.currentPage = 0;
  }
  if (
    typeof nextPagination.currentPage === 'number' &&
    nextPagination.currentPage >= 0 &&
    (nextPagination !== prevPagination || !prevPagination)
  ) {
    rt.currentPage = Math.floor(nextPagination.currentPage);
  } else if (!prevPagination) {
    rt.currentPage = 0;
  }
}

export function getTablePaginationInfo(rt: TableRuntime): TablePaginationInfo {
  const enabled = Boolean(rt.options.pagination) && !rt.remoteModel;
  const totalRows = rt.processedRows.length;
  const totalPages = enabled ? Math.max(1, Math.ceil(totalRows / rt.pageSize)) : 1;
  const page = enabled ? Math.max(0, Math.min(totalPages - 1, rt.currentPage)) : 0;
  return { enabled, page, pageSize: rt.pageSize, totalRows, totalPages };
}

export function getTableStateSnapshot(rt: TableRuntime): TableState {
  return buildTableStateSnapshot({
    sorts: rt.sorts,
    searchQuery: rt.searchQuery,
    columnFilterValues: rt.columnFilterValues,
    filterExpression: rt.filterExpression,
    columnOrder: rt.columnOrder,
    columnWidths: rt.columnWidths,
    hiddenColumns: rt.hiddenColumns,
    pinnedColumns: rt.pinnedColumns,
    pinnedRowKeys: rt.pinnedRowKeys,
    rowOrder: rt.rowOrder,
    selectedRowKeys: rt.selectedRowKeys,
    calculatedColumns: rt.calculatedColumns,
    options: rt.options,
    selectionMode: rt.selectionMode,
    excludedRowKeys: rt.excludedRowKeys,
    focusedRowKey: rt.focusedRowKey,
    collapsedGroups: rt.collapsedGroups,
    expandedGroups: rt.expandedGroups,
    collapsedColumnGroups: rt.collapsedColumnGroups,
    groupBy: rt.groupBy,
    pivotConfig: rt.pivotConfig,
    conditionalFormats: rt.conditionalFormats,
  });
}

export function setTablePivotConfig(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  config: TablePivotConfig | null
): void {
  const next = config ? normalizePivotConfig(config) : null;
  rt.pivotConfig = next;
  if (!next?.enabled) rt.pivotResult = null;
  rt.currentPage = 0;
  rt.dom.scrollerEl.scrollTop = 0;
  hooks.buildControls();
  hooks.recomputeRows();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  hooks.renderTotalsRow();
  rt.options.onPivotChange?.(next ? normalizePivotConfig(next) : null);
  hooks.emitStateChange();
}

export function setTableConditionalFormats(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  rules: TableConditionalFormatRule[]
): void {
  rt.conditionalFormats = structuredClone(rules);
  rt.conditionalFormatCtx = rt.conditionalFormats.length
    ? prepareConditionalFormatContext(rt.processedRows, rt.columns, rt.conditionalFormats)
    : null;
  hooks.renderVisibleRows();
  hooks.emitStateChange();
}

export function setTableCalculatedColumns(
  rt: TableRuntime,
  definitions: TableCalculatedColumn[],
  setStateFn: (patch: Partial<TableState>) => void
): ReadonlyMap<string, string> {
  if (rt.options.remoteRowSource && definitions.length) {
    return new Map([['', rt.messages.calculationsRequireLocalRows]]);
  }
  const { errors } = buildCalculatedColumns(definitions, rt.baseColumns, rt.messages);
  if (errors.size === 0) setStateFn({ calculatedColumns: definitions });
  return errors;
}

export function setTableSorts(rt: TableRuntime, hooks: TableCoordinatorHooks, sorts: TableSort[]): void {
  rt.sorts = sorts.map((s) => ({ ...s }));
  hooks.recomputeRows();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  rt.options.onSortChange?.(rt.sorts.map((s) => ({ ...s })));
  hooks.emitStateChange();
}

function applyFilterQueryChange(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  options: { resetPage?: boolean; syncPanels?: boolean } = {}
): void {
  const hadAllMatching = clearTableAllMatchingSelectionState(rt);
  if (options.resetPage) rt.currentPage = 0;
  rt.dom.scrollerEl.scrollTop = 0;
  hooks.recomputeRows();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  if (options.syncPanels) hooks.syncPanels();
  if (hadAllMatching) hooks.emitSelectionChange();
  hooks.emitFilterChange();
}

export function setTableSearchQuery(rt: TableRuntime, hooks: TableCoordinatorHooks, query: string): void {
  rt.searchQuery = query.trim().toLowerCase();
  if (rt.searchInputEl && rt.searchInputEl.value !== query) rt.searchInputEl.value = query;
  applyFilterQueryChange(rt, hooks);
}

export function setTableFilterExpression(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  expression: TableFilterExpression | null
): void {
  rt.filterExpression = structuredClone(expression);
  applyFilterQueryChange(rt, hooks, { resetPage: true });
}

export function setTableGroupBy(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  groupBy: string | string[] | undefined
): void {
  const normalized = Array.isArray(groupBy) ? groupBy.filter(Boolean) : groupBy;
  rt.groupBy = Array.isArray(normalized) && normalized.length === 0 ? undefined : normalized;
  rt.collapsedGroups.clear();
  rt.expandedGroups.clear();
  hooks.recomputeRows();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  hooks.syncPanels();
  hooks.emitStateChange();
}

export function clearAllTableFilters(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  rt.columnFilterValues.clear();
  rt.filterExpression = null;
  rt.searchQuery = '';
  if (rt.searchInputEl) rt.searchInputEl.value = '';
  applyFilterQueryChange(rt, hooks, { resetPage: true, syncPanels: true });
}

export function setTableColumnFilter(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  key: string,
  filter: TableColumnFilter | null
): void {
  if (filter === null || (typeof filter === 'string' && filter.trim() === '')) {
    rt.columnFilterValues.delete(key);
  } else {
    rt.columnFilterValues.set(key, structuredClone(filter));
  }
  applyFilterQueryChange(rt, hooks, { syncPanels: true });
}

export function setTableColumnOrder(rt: TableRuntime, hooks: TableCoordinatorHooks, order: string[]): void {
  const merged = mergeColumnOrderKeys(rt.columns, order);
  rt.columnOrder = enforceColumnLocksOnOrder(rt.columns, merged, rt.columnOrder);
  rt.findDirty = true;
  hooks.buildControls();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  rt.options.onColumnOrderChange?.([...rt.columnOrder]);
  hooks.emitStateChange();
}

export function moveTableColumn(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  key: string,
  toIndex: number
): void {
  const col = rt.columns.find((c) => c.key === key);
  if (col?.lockPosition) return;
  const currentIdx = rt.columnOrder.indexOf(key);
  if (currentIdx === -1) return;
  const clamped = Math.max(0, Math.min(rt.columnOrder.length - 1, toIndex));
  if (clamped === currentIdx) return;
  const next = [...rt.columnOrder];
  next.splice(currentIdx, 1);
  next.splice(clamped, 0, key);
  setTableColumnOrder(rt, hooks, next);
}

export function applyTableColumnWidths(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  widths: Map<string, number>
): void {
  if (!widths.size) return;
  for (const [key, width] of widths) rt.columnWidths.set(key, width);
  rt.dom.spacerEl.style.minWidth = Math.max(getTableTotalWidth(rt), rt.dom.scrollerEl.clientWidth) + 'px';
  hooks.rebuildRowLayout();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  hooks.renderTotalsRow();
  for (const [key, width] of widths) rt.options.onColumnResize?.(key, width);
  hooks.emitStateChange();
}

export function setTableColumnWidth(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  key: string,
  width: number
): void {
  const col = rt.columns.find((c) => c.key === key);
  if (col) applyTableColumnWidths(rt, hooks, new Map([[key, clampColumnWidth(col, width)]]));
}

export function fitTableColumnsToContent(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  applyTableColumnWidths(
    rt,
    hooks,
    measureColumnWidths(getTableVisibleColumns(rt), rt.processedRows, getComputedStyle(rt.dom.rootEl))
  );
}

export function fitTableColumnToContent(rt: TableRuntime, hooks: TableCoordinatorHooks, key: string): void {
  const col = rt.columns.find((c) => c.key === key);
  if (col) applyTableColumnWidths(rt, hooks, measureColumnWidths([col], rt.processedRows, getComputedStyle(rt.dom.rootEl)));
}

export function fitTableColumnsToViewport(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  if (!rt.dom.scrollerEl.clientWidth) return;
  const visible = getTableVisibleColumns(rt);
  const activePins = getTableLayoutPins(rt);
  const fixed = visible.filter((col) => activePins.has(col.key));
  const available = fixed.reduce(
    (width, col) => width - getTableColumnWidth(rt, col),
    rt.dom.scrollerEl.clientWidth - getTableDragColWidth(rt) - getTableSelectColWidth(rt)
  );
  applyTableColumnWidths(
    rt,
    hooks,
    fitViewportWidths(
      visible.filter((col) => !activePins.has(col.key)),
      (col) => getTableColumnWidth(rt, col),
      Math.max(0, available)
    )
  );
}

export function setTablePinnedRowKeys(rt: TableRuntime, hooks: TableCoordinatorHooks, keys: string[]): void {
  rt.pinnedRowKeys = new Set(keys);
  hooks.renderPinnedRecords();
  hooks.updateRowActionButtons();
  hooks.emitStateChange();
}

function commitRowOrder(rt: TableRuntime, hooks: TableCoordinatorHooks, nextOrder: string[] | null): boolean {
  if (!nextOrder) return false;
  rt.rowOrder = nextOrder;
  hooks.recomputeRows();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  hooks.emitStateChange();
  return true;
}

export function moveTableRow(rt: TableRuntime, hooks: TableCoordinatorHooks, rowKey: string, direction: 'up' | 'down'): boolean {
  if (!canMoveTableRows(rt)) return false;
  return commitRowOrder(
    rt,
    hooks,
    computeDirectionalRowMove(rt.options.rows, getOrderedTableLocalRows(rt), rt.processedRows, rowKey, direction, rt.options)
  );
}

export function moveTableRowTo(rt: TableRuntime, hooks: TableCoordinatorHooks, sourceRowKey: string, targetRowKey: string): boolean {
  if (!canMoveTableRows(rt) || sourceRowKey === targetRowKey) return false;
  return commitRowOrder(
    rt,
    hooks,
    computeTargetRowMove(rt.options.rows, getOrderedTableLocalRows(rt), sourceRowKey, targetRowKey, rt.options)
  );
}

export function renderTablePinnedRecordsUi(rt: TableRuntime): void {
  rt.pinnedRecordsSignature = renderTablePinnedRecords(rt.dom.pinnedRecordsEl, {
    columns: getTableVisibleColumns(rt),
    hasRemoteModel: Boolean(rt.remoteModel),
    pinnedRowKeys: rt.pinnedRowKeys,
    findDataRowByKey: (key) => findTableDataRowByKey(rt, key),
    messages: rt.messages,
    currentSignature: rt.pinnedRecordsSignature,
  });
}

export function moveTableFocusedRow(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  direction: 'up' | 'down'
): void {
  const key = rt.focusedRowKey;
  const moved = key !== null && moveTableRow(rt, hooks, key, direction);
  if (moved && rt.focusedDisplayIndex >= 0) hooks.ensureRowVisible(rt.focusedDisplayIndex);
  rt.dom.rowActionStatus.textContent = moved
    ? direction === 'up'
      ? rt.messages.rowMovedUp
      : rt.messages.rowMovedDown
    : rt.messages.rowCannotMove;
}

export function updateTableRowActionButtons(rt: TableRuntime): void {
  const [pin, up, down, clear] = rt.rowActionButtons;
  if (!pin || !up || !down || !clear) return;
  const key = rt.focusedRowKey;
  const pinned = key !== null && rt.pinnedRowKeys.has(key);
  pin.textContent = pinned ? rt.messages.unpinRow : rt.messages.pinRow;
  pin.disabled = key === null || rt.focusedDisplayIndex < 0;
  clear.disabled = !rt.pinnedRowKeys.size;
  up.disabled = down.disabled = pin.disabled || !canMoveTableRows(rt);
}

export function setTableColumnVisibility(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  key: string,
  visible: boolean
): void {
  const col = rt.columns.find((c) => c.key === key);
  if (!visible && col?.lockVisible) return;
  if (visible) rt.hiddenColumns.delete(key);
  else if (getTableVisibleColumns(rt).length > 1) rt.hiddenColumns.add(key);
  else return;
  recomputeTableFlexWidths(rt);
  reconcileTableCellSelection(rt, hooks);
  hooks.buildControls();
  hooks.recomputeRows();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  rt.options.onColumnVisibilityChange?.([...rt.hiddenColumns]);
  hooks.emitStateChange();
}

export function setTableColumnPin(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  key: string,
  pin: TablePinPosition
): void {
  const col = rt.columns.find((c) => c.key === key);
  if (col?.lockPinned) return;
  if (pin === 'left' || pin === 'right') rt.pinnedColumns.set(key, pin);
  else rt.pinnedColumns.delete(key);
  recomputeTableFlexWidths(rt);
  reconcileTableCellSelection(rt, hooks);
  rt.findDirty = true;
  hooks.buildControls();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  const record: Record<string, 'left' | 'right'> = {};
  for (const [k, v] of rt.pinnedColumns.entries()) record[k] = v;
  rt.options.onColumnPinChange?.(record);
  hooks.emitStateChange();
}

export function toggleTableColumnGroup(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  groupId: string
): boolean {
  const nextCollapsed = !rt.collapsedColumnGroups.has(groupId);
  setTableColumnGroupCollapsed(rt, hooks, groupId, nextCollapsed);
  return nextCollapsed;
}

export function setTableColumnGroupCollapsed(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  groupId: string,
  collapsed: boolean
): void {
  if (collapsed) rt.collapsedColumnGroups.add(groupId);
  else rt.collapsedColumnGroups.delete(groupId);
  recomputeTableFlexWidths(rt);
  reconcileTableCellSelection(rt, hooks);
  rt.findDirty = true;
  hooks.buildControls();
  hooks.rebuildRowLayout();
  syncTableGridDimensions(rt);
  hooks.renderHeader();
  hooks.renderVisibleRows();
  hooks.renderTotalsRow();
  hooks.emitStateChange();
}

function serializeColumnFilters(filters: Map<string, TableColumnFilter>): string {
  return JSON.stringify([...filters.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

export function applyTableStatePatch(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  patch: Partial<TableState>,
  notify: boolean
): boolean {
  const prevSearch = rt.searchQuery;
  const prevFilters = serializeColumnFilters(rt.columnFilterValues);
  const prevExpr = JSON.stringify(rt.filterExpression ?? null);

  if (Array.isArray(patch.calculatedColumns)) {
    rt.calculatedColumns = structuredClone(patch.calculatedColumns);
    hooks.resolveColumns();
    hooks.syncColumnOrderWithColumns();
  }
  if (Array.isArray(patch.conditionalFormats)) rt.conditionalFormats = structuredClone(patch.conditionalFormats);
  if (patch.pinnedRowKeys) rt.pinnedRowKeys = new Set(patch.pinnedRowKeys);
  if (patch.rowOrder) rt.rowOrder = [...new Set(patch.rowOrder)];
  if ('filterExpression' in patch) rt.filterExpression = structuredClone(patch.filterExpression ?? null);
  if (patch.sorts) rt.sorts = patch.sorts.map((s) => ({ ...s }));
  if (patch.searchQuery !== undefined) rt.searchQuery = patch.searchQuery.trim().toLowerCase();
  if (patch.columnFilters) {
    rt.columnFilterValues = new Map(
      Object.entries(patch.columnFilters).map(([k, v]) => [k, structuredClone(v)])
    );
  }
  const colsByKey = new Map(rt.columns.map((c) => [c.key, c]));
  if (patch.columnOrder) {
    const prevOrder = [...rt.columnOrder];
    const merged = mergeColumnOrderKeys(rt.columns, patch.columnOrder);
    rt.columnOrder = enforceColumnLocksOnOrder(rt.columns, merged, prevOrder);
  }
  if (patch.columnWidths) rt.columnWidths = new Map(Object.entries(patch.columnWidths));
  if (patch.hiddenColumns) {
    const nextHidden = new Set<string>();
    for (const key of patch.hiddenColumns) {
      const col = colsByKey.get(key);
      if (col && !col.lockVisible) nextHidden.add(key);
    }
    if (rt.columns.length > 0 && rt.columns.every((col) => nextHidden.has(col.key))) {
      const keepKey =
        rt.columnOrder.find((key) => colsByKey.has(key) && !rt.hiddenColumns.has(key)) ??
        rt.columns[0]?.key;
      if (keepKey) nextHidden.delete(keepKey);
    }
    rt.hiddenColumns = nextHidden;
  }
  if (patch.pinnedColumns) {
    const nextPinned = new Map<string, 'left' | 'right'>();
    for (const [key, pin] of Object.entries(patch.pinnedColumns)) {
      const col = colsByKey.get(key);
      if (!col || col.lockPinned) continue;
      if (pin === 'left' || pin === 'right') nextPinned.set(key, pin);
    }
    for (const col of rt.columns) {
      if (!col.lockPinned) continue;
      const lockedPin = rt.pinnedColumns.get(col.key);
      if (lockedPin) nextPinned.set(col.key, lockedPin);
    }
    rt.pinnedColumns = nextPinned;
  }

  const queryChanged =
    rt.searchQuery !== prevSearch ||
    serializeColumnFilters(rt.columnFilterValues) !== prevFilters ||
    JSON.stringify(rt.filterExpression ?? null) !== prevExpr;
  const patchRestoresSelection =
    patch.selectionMode !== undefined ||
    patch.selectedRowKeys !== undefined ||
    patch.excludedRowKeys !== undefined;
  let resetAllMatching = false;
  if (queryChanged && rt.selectionMode === 'allMatching' && !patchRestoresSelection) {
    rt.selectionMode = 'explicit';
    rt.selectedRowKeys.clear();
    rt.excludedRowKeys.clear();
    resetAllMatching = true;
  }

  if (patch.selectedRowKeys) rt.selectedRowKeys = new Set(patch.selectedRowKeys);
  if (patch.selectionMode !== undefined) rt.selectionMode = patch.selectionMode;
  else if (patch.selectedRowKeys) rt.selectionMode = 'explicit';
  if (patch.excludedRowKeys) rt.excludedRowKeys = new Set(patch.excludedRowKeys);
  else if (patch.selectionMode === 'explicit') rt.excludedRowKeys.clear();
  enforceTableSelectionRules(rt);
  if (patch.focusedRowKey !== undefined) rt.focusedRowKey = patch.focusedRowKey;
  if (patch.collapsedGroups) rt.collapsedGroups = new Set(patch.collapsedGroups);
  if (patch.expandedGroups) rt.expandedGroups = new Set(patch.expandedGroups);
  if (patch.collapsedColumnGroups) rt.collapsedColumnGroups = new Set(patch.collapsedColumnGroups);
  if ('groupBy' in patch) {
    const normalized = Array.isArray(patch.groupBy) ? patch.groupBy.filter(Boolean) : patch.groupBy;
    rt.groupBy =
      normalized === null || normalized === undefined || (Array.isArray(normalized) && normalized.length === 0)
        ? undefined
        : normalized;
  }
  if ('pivot' in patch) {
    rt.pivotConfig = patch.pivot ? normalizePivotConfig(patch.pivot) : null;
    if (!rt.pivotConfig?.enabled) rt.pivotResult = null;
  }
  if (notify && resetAllMatching) hooks.emitSelectionChange();
  if (notify) hooks.emitStateChange();
  return resetAllMatching;
}

export function resolveTableColumnsState(rt: TableRuntime, pruneBaseColumns = false): void {
  const previousKeys = rt.columns.map((column) => column.key);
  const previousBaseKeys = new Set(rt.baseColumns.map((column) => column.key));
  rt.baseColumns = resolveTableColumns(rt.options);
  const definitions = rt.options.remoteRowSource ? [] : rt.calculatedColumns;
  const { columns, errors } = buildCalculatedColumns(definitions, rt.baseColumns, rt.messages);
  rt.columns = [
    ...rt.baseColumns,
    ...columns.map((column) => ({ ...column, valueFormat: withTableLocale(column.valueFormat, rt.options.locale) })),
  ];
  rt.calculatedColumnErrors = errors;
  if (rt.options.remoteRowSource && rt.calculatedColumns.length) {
    rt.calculatedColumnErrors.set('', rt.messages.calculationsRequireLocalRows);
  }
  const keys = new Set(rt.columns.map((column) => column.key));
  const removed = new Set(
    previousKeys.filter((key) => !keys.has(key) && (pruneBaseColumns || !previousBaseKeys.has(key)))
  );
  if (!removed.size) return;
  const prevGroupBy = JSON.stringify(rt.groupBy ?? null);
  const nextState = pruneRemovedColumnsFromState(removed, {
    sorts: rt.sorts,
    columnFilterValues: rt.columnFilterValues,
    columnWidths: rt.columnWidths,
    hiddenColumns: rt.hiddenColumns,
    pinnedColumns: rt.pinnedColumns,
    filterExpression: rt.filterExpression,
    groupBy: rt.groupBy,
    activeCell: rt.activeCell,
    rangeAnchor: rt.rangeAnchor,
    cellRanges: rt.cellRanges,
    pivotConfig: rt.pivotConfig,
  });
  rt.sorts = nextState.sorts;
  rt.filterExpression = nextState.filterExpression;
  rt.groupBy = nextState.groupBy;
  if (JSON.stringify(rt.groupBy ?? null) !== prevGroupBy) {
    rt.collapsedGroups.clear();
    rt.expandedGroups.clear();
  }
  rt.activeCell = nextState.activeCell;
  rt.rangeAnchor = nextState.rangeAnchor;
  rt.cellRanges = nextState.cellRanges;
  rt.pivotConfig = nextState.pivotConfig;
}
