import {
  buildFilterFromProfileBin,
  buildFilterFromProfileValue,
  computeTableColumnProfile,
} from './column-profile.js';
import { openColumnProfileDialog } from './column-profile-dialog.js';
import { prepareConditionalFormatContext } from './conditional-format.js';
import {
  buildPivotDrillRequest,
  isPivotDrillableColumnKey,
  resolveLocalPivotDrillDown,
} from './pivot-drill.js';
import { openPivotDrillDialog } from './pivot-drill-dialog.js';
import { computeTablePivot, PIVOT_SUBTOTAL_FIELD } from './pivot-engine.js';
import {
  buildRemoteExportRequestPayload,
  formatRemoteExportScopeSummary,
} from './remote-export.js';
import { renderRemoteExportBanner } from './remote-export-banner.js';
import { syncTableScrollShadows } from './table-scroll-shadows.js';
import { computeColumnWindow, type ColumnWindow, type RemoteQueryParams } from './remote-row-model.js';
import {
  buildRemoteDisplayRows,
  buildRemoteQueryParams,
  findMaterializedDisplayRowIndex,
  forEachMaterializedDisplayRow,
  renderRemoteErrorBanner,
  serializeRemoteQueryParams,
} from './remote-view.js';
import {
  buildRowHeightLayout,
  computeDomScrollHeight,
  domScrollTopToLogical,
  logicalScrollTopToDom,
} from './row-heights.js';
import {
  buildDisplayRows,
  collectAllLocalGroupKeys,
  collectTreeParentKeys,
  processTableRows,
  type DisplayRow,
} from './row-model.js';
import { renderTablePagination } from './table-controls.js';
import type { TableExportContext } from './table-export-helpers.js';
import { renderTableTotalsAndPinnedBottom } from './table-panel-popups.js';
import {
  enforceTableSelectionRules,
  getTableSelectedCount,
  getTableSelectionDescriptor,
  reconcileTableCellSelection,
} from './table-selection-find-coordinator.js';
import {
  findTableDisplayDataRowByKey,
  formatTableCount,
  getOrderedTableLocalRows,
  getTableColumnWidth,
  getTableDisplayRowKey,
  getTableDragColWidth,
  getTableLayoutPins,
  getTableOverscan,
  getTableRemoteLoadedEntries,
  getTableRowHeight,
  getTableSelectColWidth,
  getTableShowRowDragHandle,
  getTableTotalWidth,
  getTableVisibleColumns,
  isTablePivotActive,
  recomputeTableFlexWidths,
  type TableCoordinatorHooks,
  type TableRuntime,
} from './table-runtime.js';
import { computeColumnScrollLeft } from './table-viewport-wiring.js';
import type {
  TableColumn,
  TableColumnProfile,
  TableConditionalFormatRule,
  TablePivotDrillRequest,
  TablePivotDrillResult,
  TableRemoteExportFormat,
  TableRemoteExportJobState,
  TableRemoteExportScope,
  TableRow,
} from './types.js';

export function getTableRemoteQueryParams(rt: TableRuntime): RemoteQueryParams {
  return buildRemoteQueryParams({
    columnFilterValues: rt.columnFilterValues,
    groupBy: rt.groupBy,
    columns: rt.columns,
    sorts: rt.sorts,
    searchQuery: rt.searchQuery,
    filterExpression: rt.filterExpression,
    pivotConfig: rt.pivotConfig,
    selectionEligibility: rt.options.selectionEligibility,
  });
}

export function getTableRemoteStats(rt: TableRuntime): {
  totalRows: number;
  cachedBlocks: number;
  loading: boolean;
  error: string | null;
} | null {
  if (!rt.remoteModel) return null;
  return {
    totalRows: rt.remoteModel.getTotalRows(),
    cachedBlocks: rt.remoteModel.getCachedBlockCount(),
    loading: rt.remoteModel.isLoading(),
    error: rt.remoteModel.getLastError(),
  };
}

export function computeTableActiveColumnWindow(
  rt: TableRuntime,
  visibleCols: TableColumn[],
  pins = getTableLayoutPins(rt)
): ColumnWindow {
  return computeColumnWindow(
    visibleCols,
    pins,
    (col) => getTableColumnWidth(rt, col),
    rt.dom.rootEl.dir === 'rtl' ? -rt.dom.scrollerEl.scrollLeft : rt.dom.scrollerEl.scrollLeft,
    rt.dom.scrollerEl.clientWidth || 600,
    {
      virtualizeColumns: rt.options.virtualizeColumns,
      columnOverscan: rt.options.columnOverscan,
    }
  );
}

function applyMinWidths(rt: TableRuntime): void {
  const totalWidth = Math.max(getTableTotalWidth(rt), rt.dom.scrollerEl.clientWidth);
  const w = `${totalWidth}px`;
  rt.dom.headerWrapEl.style.minWidth = w;
  rt.dom.groupHeaderEl.style.minWidth = w;
  rt.dom.headerEl.style.minWidth = w;
  rt.dom.filterRowEl.style.minWidth = w;
  rt.dom.spacerEl.style.minWidth = w;
}

export function syncTableGridDimensions(rt: TableRuntime): void {
  const colCount =
    getTableVisibleColumns(rt).length + (rt.options.selectable ? 1 : 0) + (getTableShowRowDragHandle(rt) ? 1 : 0);
  rt.dom.scrollerEl.setAttribute('aria-rowcount', String(rt.displayRows.length + 1));
  rt.dom.scrollerEl.setAttribute('aria-colcount', String(colCount));
  applyMinWidths(rt);
  if (rt.dom.scrollerEl.clientWidth > 0) {
    const maxScrollLeft = Math.max(0, getTableTotalWidth(rt) - rt.dom.scrollerEl.clientWidth);
    if (rt.options.dir === 'rtl') {
      if (rt.dom.scrollerEl.scrollLeft < -maxScrollLeft) rt.dom.scrollerEl.scrollLeft = -maxScrollLeft;
    } else if (rt.dom.scrollerEl.scrollLeft > maxScrollLeft) {
      rt.dom.scrollerEl.scrollLeft = maxScrollLeft;
    }
  }
}

export function syncTableRemoteView(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  rt.findDirty = true;
  if (!rt.remoteModel) return;
  if (rt.remoteModel.isGrouped() && rt.remoteExpandAllMaxDepth !== null) {
    const queryParams = getTableRemoteQueryParams(rt);
    for (let pass = 0; pass < 16; pass++) {
      const scan = buildRemoteDisplayRows(rt.remoteModel, rt.expandedRemoteGroups);
      let added = false;
      forEachMaterializedDisplayRow(scan.displayRows, (row) => {
        if (
          row.kind === 'group' &&
          row.depth < rt.remoteExpandAllMaxDepth! &&
          !rt.remoteCollapsedGroupOverrides.has(row.groupKey) &&
          !rt.expandedRemoteGroups.has(row.groupKey)
        ) {
          rt.expandedRemoteGroups.add(row.groupKey);
          added = true;
          const targetGroup = rt.remoteModel!.findGroupByKey(row.groupKey);
          if (
            targetGroup &&
            targetGroup.childCount === undefined &&
            !rt.remoteModel!.hasLoadedGroupChildren(targetGroup.path)
          ) {
            rt.remoteModel!.ensureGroupChildren(targetGroup.path, queryParams, 0, 0);
          }
        }
      });
      if (!added) break;
    }
  }
  const projected = buildRemoteDisplayRows(rt.remoteModel, rt.expandedRemoteGroups);
  rt.remoteExpandedGroupSpans = projected.expandedGroupSpans;
  rt.displayRows = projected.displayRows;
  rt.processedRows = projected.loadedRows;
  enforceTableSelectionRules(rt);
  reconcileTableCellSelection(rt, hooks);
  rt.conditionalFormatCtx = rt.conditionalFormats.length
    ? prepareConditionalFormatContext(rt.processedRows, rt.columns, rt.conditionalFormats)
    : null;
  recomputeTableFlexWidths(rt);
  hooks.rebuildRowLayout();
  syncTableGridDimensions(rt);
  renderRemoteErrorBanner(rt.dom.remoteBannerEl, rt.remoteModel.getLastError(), rt.messages, () => {
    hooks.retryRemote();
    rt.dom.scrollerEl.focus();
  });
  hooks.updateCountText();
  hooks.renderPagination();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  hooks.renderTotalsRow();
  if (rt.remoteModel.isGrouped() && rt.remoteExpandedGroupSpans.length > 0) {
    ensureVisibleTableRemoteBlocks(rt);
  }
}

export function renderTablePaginationUi(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  renderTablePagination(
    rt.dom.paginationEl,
    hooks.getPaginationInfo(),
    rt.options,
    rt.messages,
    (count) => formatTableCount(rt, count),
    {
      onSetPage: hooks.setPage,
      onSetPageSize: hooks.setPageSize,
    }
  );
}

export function recomputeTableRows(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  if (rt.remoteModel) {
    const nextParams = getTableRemoteQueryParams(rt);
    const nextSig = serializeRemoteQueryParams(nextParams);
    if (rt.lastRemoteQuerySig === nextSig) {
      rt.findDirty = true;
      enforceTableSelectionRules(rt);
      reconcileTableCellSelection(rt, hooks);
      rt.conditionalFormatCtx = rt.conditionalFormats.length
        ? prepareConditionalFormatContext(rt.processedRows, rt.columns, rt.conditionalFormats)
        : null;
      recomputeTableFlexWidths(rt);
      hooks.rebuildRowLayout();
      syncTableGridDimensions(rt);
      hooks.updateCountText();
      hooks.renderPagination();
      hooks.renderHeader();
      hooks.renderVisibleRows();
      hooks.renderTotalsRow();
      return;
    }
    rt.lastRemoteQuerySig = nextSig;
    rt.expandedRemoteGroups.clear();
    rt.remoteExpandAllMaxDepth = null;
    rt.remoteCollapsedGroupOverrides.clear();
    rt.remoteModel.invalidateAndReset(nextParams);
    hooks.syncRemoteView();
    return;
  }
  if (isTablePivotActive(rt) && rt.pivotConfig) {
    const filtered = processTableRows(
      getOrderedTableLocalRows(rt),
      rt.columns,
      rt.searchQuery,
      rt.columnFilterValues,
      [],
      rt.filterExpression
    );
    rt.filteredSourceRows = filtered.processedRows;
    rt.pivotResult = computeTablePivot(
      rt.filteredSourceRows,
      rt.columns,
      rt.pivotConfig,
      rt.sorts,
      rt.messages,
      rt.options.locale
    );
    rt.processedRows = rt.pivotResult.rows;
    rt.columnMaxValues = new Map();
    rt.pivotLiveStatus = rt.messages.pivotStatusEnabled(
      rt.pivotResult.dataRowCount,
      rt.pivotResult.columns.length
    );
    if (rt.pivotPanelOpen) hooks.syncPivotPanel();
  } else {
    rt.pivotResult = null;
    closeTablePivotDrill(rt, false);
    const { processedRows, columnMaxValues } = processTableRows(
      getOrderedTableLocalRows(rt),
      rt.columns,
      rt.searchQuery,
      rt.columnFilterValues,
      rt.sorts,
      rt.filterExpression
    );
    rt.filteredSourceRows = processedRows;
    rt.processedRows = processedRows;
    rt.columnMaxValues = columnMaxValues;
  }
  enforceTableSelectionRules(rt);
  if (rt.options.pagination && !rt.remoteModel) {
    const maxPage = Math.max(0, Math.ceil(rt.processedRows.length / rt.pageSize) - 1);
    if (rt.currentPage > maxPage) rt.currentPage = maxPage;
    if (rt.currentPage < 0) rt.currentPage = 0;
  } else if (!rt.options.pagination) {
    rt.currentPage = 0;
  }
  rt.conditionalFormatCtx = rt.conditionalFormats.length
    ? prepareConditionalFormatContext(rt.processedRows, rt.columns, rt.conditionalFormats)
    : null;
  hooks.rebuildDisplayRows();
  hooks.syncFocusedIndexFromKey();
  hooks.updateCountText();
  hooks.renderPagination();
  recomputeTableFlexWidths(rt);
  applyMinWidths(rt);
  hooks.rebuildRowLayout();
}

export function syncTableFocusedIndexFromKey(rt: TableRuntime): void {
  if (rt.focusedRowKey === null) {
    if (rt.focusedDisplayIndex >= rt.displayRows.length) rt.focusedDisplayIndex = rt.displayRows.length - 1;
    return;
  }
  rt.focusedDisplayIndex = findMaterializedDisplayRowIndex(
    rt.displayRows,
    (entry) => entry.kind === 'data' && getTableDisplayRowKey(rt, entry.row, entry.dataIndex) === rt.focusedRowKey
  );
  if (!rt.remoteModel && rt.focusedDisplayIndex === -1 && !findTableDisplayDataRowByKey(rt, rt.focusedRowKey)) {
    rt.focusedRowKey = null;
  }
}

export function updateTableCountText(rt: TableRuntime, _hooks: TableCoordinatorHooks, enforce = false): void {
  const baseText = rt.remoteModel
    ? rt.messages.rowCount(formatTableCount(rt, rt.remoteModel.getTotalRows()))
    : isTablePivotActive(rt)
      ? rt.messages.rowCount(formatTableCount(rt, rt.pivotResult?.dataRowCount ?? rt.processedRows.length))
      : rt.processedRows.length === rt.options.rows.length
        ? rt.messages.rowCount(formatTableCount(rt, rt.processedRows.length))
        : rt.messages.filteredRowCount(formatTableCount(rt, rt.processedRows.length), formatTableCount(rt, rt.options.rows.length));
  if (
    rt.options.selectable &&
    rt.remoteModel &&
    rt.selectionMode === 'allMatching' &&
    rt.options.isRowSelectable &&
    rt.options.selectionEligibility &&
    rt.remoteModel.getSelectableTotalRows() === null
  ) {
    rt.dom.countEl.textContent =
      rt.excludedRowKeys.size > 0
        ? rt.messages.selectedAndExcludedRows(
            baseText,
            rt.messages.allEligible,
            formatTableCount(rt, rt.excludedRowKeys.size)
          )
        : rt.messages.selectedRows(baseText, rt.messages.allEligible);
    return;
  }
  const selectedCount = getTableSelectedCount(rt, enforce);
  if (rt.options.selectable && selectedCount > 0) {
    rt.dom.countEl.textContent =
      rt.selectionMode === 'allMatching' && rt.excludedRowKeys.size > 0
        ? rt.messages.selectedAndExcludedRows(baseText, formatTableCount(rt, selectedCount), formatTableCount(rt, rt.excludedRowKeys.size))
        : rt.messages.selectedRows(baseText, formatTableCount(rt, selectedCount));
  } else {
    rt.dom.countEl.textContent = baseText;
  }
}

export function buildTableDisplayRowsForPage(
  rt: TableRuntime,
  pageIndex: number,
  pageSize: number,
  sourceIndexMap?: Map<TableRow, number>
): DisplayRow[] {
  let map = sourceIndexMap;
  if (!map) {
    map = new Map<TableRow, number>();
    for (let i = 0; i < rt.options.rows.length; i++) map.set(rt.options.rows[i]!, i);
  }
  const rowsForDisplay = rt.processedRows.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
  return buildDisplayRows(
    rowsForDisplay,
    getTableVisibleColumns(rt),
    isTablePivotActive(rt) ? undefined : rt.groupBy,
    rt.collapsedGroups,
    map,
    {
      treeData: isTablePivotActive(rt) ? undefined : rt.options.treeData,
      expandedDetailKeys: rt.expandedDetailKeys,
      getRowKey: (row, idx) => getTableDisplayRowKey(rt, row, idx),
      emptyGroupLabel: rt.messages.emptyGroup,
      groupIncludeFooter: rt.options.groupIncludeFooter,
      groupDefaultExpanded: rt.options.groupDefaultExpanded,
      expandedGroups: rt.expandedGroups,
    }
  );
}

export function rebuildTableDisplayRows(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  rt.findDirty = true;
  const sourceIndexMap = new Map<TableRow, number>();
  for (let i = 0; i < rt.options.rows.length; i++) sourceIndexMap.set(rt.options.rows[i]!, i);
  const pageInfo = hooks.getPaginationInfo();
  rt.displayRows = pageInfo.enabled
    ? buildTableDisplayRowsForPage(rt, pageInfo.page, pageInfo.pageSize, sourceIndexMap)
    : buildDisplayRows(
        rt.processedRows,
        getTableVisibleColumns(rt),
        isTablePivotActive(rt) ? undefined : rt.groupBy,
        rt.collapsedGroups,
        sourceIndexMap,
        {
          treeData: isTablePivotActive(rt) ? undefined : rt.options.treeData,
          expandedDetailKeys: rt.expandedDetailKeys,
          getRowKey: (row, idx) => getTableDisplayRowKey(rt, row, idx),
          emptyGroupLabel: rt.messages.emptyGroup,
          groupIncludeFooter: rt.options.groupIncludeFooter,
          groupDefaultExpanded: rt.options.groupDefaultExpanded,
          expandedGroups: rt.expandedGroups,
        }
      );
  hooks.rebuildRowLayout();
  reconcileTableCellSelection(rt, hooks);
  syncTableGridDimensions(rt);
  hooks.renderTotalsRow();
}

export function rebuildTableRowLayout(rt: TableRuntime): void {
  rt.rowLayout = buildRowHeightLayout({
    displayRows: rt.displayRows,
    columns: getTableVisibleColumns(rt),
    getColumnWidth: (col) => getTableColumnWidth(rt, col),
    baseRowHeight: getTableRowHeight(rt),
    autoRowHeight: rt.options.autoRowHeight,
    detailRowHeight:
      rt.options.detailRowHeight ??
      (rt.options.detailTable ? Math.max(80, Math.round(rt.options.detailTable.height ?? 180)) + 14 : undefined),
    getRowHeight: rt.options.getRowHeight,
  });
  const domTotalHeight = computeDomScrollHeight(rt.rowLayout.totalHeight);
  rt.dom.spacerEl.style.height = `${domTotalHeight}px`;
  const viewH = rt.dom.scrollerEl.clientHeight || 240;
  const maxScrollTop = Math.max(0, domTotalHeight - Math.max(1, viewH - (rt.dom.headerWrapEl.offsetHeight || 0)));
  if (rt.dom.scrollerEl.scrollTop > maxScrollTop) {
    rt.dom.scrollerEl.scrollTop = maxScrollTop;
  }
}

export function renderTableTotalsRowUi(rt: TableRuntime, hooks?: TableCoordinatorHooks): void {
  const pivotActive = isTablePivotActive(rt);
  const drillableCols = new Set<string>();
  if (pivotActive && rt.pivotResult) {
    for (const col of getTableVisibleColumns(rt)) {
      if (isPivotDrillableColumnKey(rt.pivotResult, col.key)) {
        drillableCols.add(col.key);
      }
    }
  }
  renderTableTotalsAndPinnedBottom({
    pinnedBottomEl: rt.dom.pinnedBottomEl,
    totalsEl: rt.dom.totalsEl,
    options: rt.options,
    messages: rt.messages,
    visibleCols: getTableVisibleColumns(rt),
    pins: getTableLayoutPins(rt),
    pivotActive,
    pivotConfig: rt.pivotConfig,
    pivotResult: rt.pivotResult,
    hasRemoteModel: Boolean(rt.remoteModel),
    remoteAggs: rt.remoteModel ? rt.remoteModel.getGrandAggregates() : null,
    remoteTotalRows: rt.remoteModel ? rt.remoteModel.getTotalRows() : 0,
    processedRows: rt.processedRows,
    selectColWidth: getTableSelectColWidth(rt),
    dragColWidth: getTableDragColWidth(rt),
    showRowDragHandle: getTableShowRowDragHandle(rt),
    totalWidth: getTableTotalWidth(rt),
    scrollerClientWidth: rt.dom.scrollerEl.clientWidth,
    getColumnWidth: (col) => getTableColumnWidth(rt, col),
    formatCount: (count) => formatTableCount(rt, count),
    pivotDrillableCols: drillableCols,
    onDrillGrandTotal: hooks
      ? (columnKey, openerEl) => {
          void drillIntoTablePivotCell(rt, hooks, null, columnKey, openerEl);
        }
      : undefined,
  });
}

export function getTableActivePivotDrill(rt: TableRuntime): TablePivotDrillResult | null {
  return rt.activePivotDrill ? { ...rt.activePivotDrill, rows: [...rt.activePivotDrill.rows] } : null;
}

export function closeTablePivotDrill(
  rt: TableRuntime,
  restoreFocus = true,
  hooks?: TableCoordinatorHooks
): void {
  const prevReq = rt.activePivotDrill?.request ?? null;
  rt.pivotDrillSeq += 1;
  rt.pivotDrillAbort?.abort();
  rt.pivotDrillAbort = null;
  const dlg = rt.pivotDrillDialog;
  rt.pivotDrillDialog = null;
  rt.activePivotDrill = null;
  dlg?.close(false);
  if (restoreFocus && typeof document !== 'undefined') {
    if (prevReq?.rowKey) {
      const cell = { rowKey: prevReq.rowKey, columnKey: prevReq.columnKey };
      rt.activeCell = cell;
      rt.rangeAnchor = cell;
      rt.cellRanges = [{ start: cell, end: cell }];
      hooks?.renderVisibleRows();
      rt.dom?.scrollerEl?.focus();
    } else if (prevReq) {
      const totalCell = rt.dom?.totalsEl?.querySelector<HTMLElement>(
        `[data-pt-total-col="${CSS.escape(prevReq.columnKey)}"]`
      );
      if (totalCell && totalCell.isConnected) totalCell.focus();
      else rt.dom?.scrollerEl?.focus();
    }
  }
}

export function drillIntoTablePivotCell(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  rowKey: string | null,
  columnKey: string,
  explicitOpenerEl?: HTMLElement | null
): Promise<TablePivotDrillResult | null> | null {
  if (!isTablePivotActive(rt) || !rt.pivotResult) return null;
  if (!isPivotDrillableColumnKey(rt.pivotResult, columnKey)) return null;

  const excludedSourceKeys: string[] = [];
  if (rt.selectionMode === 'allMatching') {
    for (const rk of rt.excludedRowKeys) excludedSourceKeys.push(rk);
  }
  const request = buildPivotDrillRequest({
    pivotResult: rt.pivotResult,
    rowKey,
    columnKey,
    searchQuery: rt.searchQuery,
    columnFilters: rt.columnFilterValues,
    filterExpression: rt.filterExpression,
    excludedRowKeys: excludedSourceKeys,
  });
  if (!request) return null;

  closeTablePivotDrill(rt, false);
  if (rowKey !== null) {
    const targetCell = { rowKey, columnKey };
    rt.activeCell = targetCell;
    rt.rangeAnchor = targetCell;
    rt.cellRanges = [{ start: targetCell, end: targetCell }];
    const idx = rt.displayRows.findIndex(
      (e) => e.kind === 'data' && e.row.__ptPivotKey === rowKey
    );
    if (idx >= 0) {
      rt.focusedDisplayIndex = idx;
      rt.focusedRowKey = rowKey;
    }
    hooks.renderVisibleRows();
  }

  const openerEl =
    explicitOpenerEl ??
    (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null) ??
    rt.dom?.scrollerEl ??
    null;

  if (typeof document !== 'undefined') {
    rt.pivotDrillDialog = openPivotDrillDialog({
      initialRequest: request,
      dir: rt.options.dir === 'rtl' ? 'rtl' : 'ltr',
      locale: rt.options.locale,
      openerEl,
      messages: rt.messages,
      onClose: () => closeTablePivotDrill(rt, true, hooks),
    });
  }

  if (rt.options.onPivotDrillDown) {
    const runAttempt = async (): Promise<TablePivotDrillResult | null> => {
      rt.pivotDrillAbort?.abort();
      const controller = new AbortController();
      rt.pivotDrillAbort = controller;
      const seq = ++rt.pivotDrillSeq;
      const epoch = rt.dataEpoch;
      const attemptReq: TablePivotDrillRequest = { ...request, signal: controller.signal };
      rt.activePivotDrill = {
        request: attemptReq,
        rows: [],
        columns: rt.columns,
        recomputedAggregate: null,
        totalRows: 0,
      };
      rt.pivotDrillDialog?.setLoading(attemptReq);
      try {
        const raw = await rt.options.onPivotDrillDown!(attemptReq);
        if (seq !== rt.pivotDrillSeq || epoch !== rt.dataEpoch || rt.destroyed || controller.signal.aborted) {
          return null;
        }
        rt.pivotDrillAbort = null;
        const normalized: TablePivotDrillResult = Array.isArray(raw)
          ? {
              request: attemptReq,
              rows: raw,
              columns: rt.columns,
              recomputedAggregate: attemptReq.aggregateValue,
              totalRows: raw.length,
            }
          : {
              request: attemptReq,
              rows: raw.rows,
              columns: raw.columns,
              recomputedAggregate: raw.recomputedAggregate,
              totalRows: raw.totalRows ?? raw.rows.length,
            };
        rt.activePivotDrill = normalized;
        rt.pivotDrillDialog?.setResult(normalized);
        return normalized;
      } catch (err) {
        if (seq !== rt.pivotDrillSeq || epoch !== rt.dataEpoch || rt.destroyed || controller.signal.aborted) {
          return null;
        }
        rt.pivotDrillAbort = null;
        const msg = err instanceof Error ? err.message : String(err);
        rt.pivotDrillDialog?.setError(attemptReq, msg, () => {
          void runAttempt();
        });
        return null;
      }
    };
    return runAttempt();
  }

  const resolved = resolveLocalPivotDrillDown({
    pivotResult: rt.pivotResult,
    request,
    sourceColumns: rt.columns,
    options: rt.options,
  });
  if (!resolved) {
    closeTablePivotDrill(rt, false);
    return null;
  }
  const pivotRow = rowKey ? rt.pivotResult.rows.find((r) => r.__ptPivotKey === rowKey) : null;
  if (pivotRow && pivotRow[PIVOT_SUBTOTAL_FIELD]) {
    resolved.request.kind = 'subtotal';
  }
  rt.activePivotDrill = resolved;
  rt.pivotDrillDialog?.setResult(resolved);
  return Promise.resolve(resolved);
}

export function ensureVisibleTableRemoteBlocks(rt: TableRuntime): void {
  if (!rt.remoteModel) return;
  const viewH = rt.dom.scrollerEl.clientHeight || 360;
  const overscan = getTableOverscan(rt);
  const rh = getTableRowHeight(rt);
  const logicalTotal = rt.rowLayout ? rt.rowLayout.totalHeight : rt.displayRows.length * rh;
  const logicalScrollTop = domScrollTopToLogical(rt.dom.scrollerEl.scrollTop, logicalTotal, viewH);
  const { startIdx, endIdx } = rt.rowLayout
    ? rt.rowLayout.findRange(logicalScrollTop, viewH, overscan)
    : {
        startIdx: Math.max(0, Math.floor(logicalScrollTop / rh) - overscan),
        endIdx: Math.max(0, Math.floor(logicalScrollTop / rh) - overscan) + Math.ceil(viewH / rh) + overscan * 2,
      };
  const params = getTableRemoteQueryParams(rt);
  if (rt.remoteModel.isGrouped()) {
    for (const span of rt.remoteExpandedGroupSpans) {
      const spanEnd = span.startDisplayIndex + span.count - 1;
      if (endIdx < span.startDisplayIndex || startIdx > spanEnd) continue;
      const localStart = Math.max(0, startIdx - span.startDisplayIndex);
      const localEnd = Math.min(span.count - 1, endIdx - span.startDisplayIndex);
      rt.remoteModel.ensureGroupChildren(span.path, params, span.firstChildIndex + localStart, span.firstChildIndex + localEnd);
    }
  } else {
    rt.remoteModel.ensureRange(startIdx, endIdx, params);
  }
}

export function handleTableScrollEvent(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  const scrollLeft = rt.dom.scrollerEl.scrollLeft;
  if (scrollLeft !== rt.lastScrollLeft) {
    rt.lastScrollLeft = scrollLeft;
    if (computeTableActiveColumnWindow(rt, getTableVisibleColumns(rt)).virtualized) {
      hooks.renderHeader();
    }
  }
  syncTableScrollShadows(rt.dom.scrollerEl);
  ensureVisibleTableRemoteBlocks(rt);
  hooks.renderVisibleRows(false);
}

export function focusTableDisplayIndex(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  index: number,
  extendRange = false
): void {
  const prevFocusedRowKey = rt.focusedRowKey;
  rt.focusedDisplayIndex = index;
  const entry = rt.displayRows[index];
  rt.focusedRowKey =
    entry && entry.kind === 'data' ? getTableDisplayRowKey(rt, entry.row, entry.dataIndex) : null;
  if (rt.focusedRowKey) {
    const visibleCols = getTableVisibleColumns(rt);
    const colKey =
      rt.activeCell?.columnKey && visibleCols.some((c) => c.key === rt.activeCell?.columnKey)
        ? rt.activeCell.columnKey
        : visibleCols[0]?.key;
    if (colKey) {
      const nextCell = { rowKey: rt.focusedRowKey, columnKey: colKey };
      if (extendRange && rt.rangeAnchor) {
        rt.activeCell = nextCell;
        rt.cellRanges =
          rt.cellRanges.length > 0
            ? [...rt.cellRanges.slice(0, -1), { start: rt.rangeAnchor, end: nextCell }]
            : [{ start: rt.rangeAnchor, end: nextCell }];
      } else {
        rt.rangeAnchor = nextCell;
        rt.activeCell = nextCell;
        rt.cellRanges = [{ start: nextCell, end: nextCell }];
      }
      hooks.updateSelectionSummary();
    }
  }
  hooks.ensureRowVisible(index);
  if (rt.remoteModel) ensureVisibleTableRemoteBlocks(rt);
  hooks.renderVisibleRows();
  if (rt.focusedRowKey !== prevFocusedRowKey) hooks.emitStateChange?.();
}

export function toggleTableGroup(rt: TableRuntime, hooks: TableCoordinatorHooks, groupKey: string): void {
  if (rt.remoteModel && rt.remoteModel.isGrouped()) {
    if (rt.expandedRemoteGroups.has(groupKey)) {
      rt.expandedRemoteGroups.delete(groupKey);
      if (rt.remoteExpandAllMaxDepth !== null) {
        rt.remoteCollapsedGroupOverrides.add(groupKey);
      }
    } else {
      rt.expandedRemoteGroups.add(groupKey);
      rt.remoteCollapsedGroupOverrides.delete(groupKey);
      const targetGroup = rt.remoteModel.findGroupByKey(groupKey);
      if (targetGroup && targetGroup.childCount === undefined && !rt.remoteModel.hasLoadedGroupChildren(targetGroup.path)) {
        rt.remoteModel.ensureGroupChildren(targetGroup.path, getTableRemoteQueryParams(rt), 0, 0);
      }
    }
    hooks.syncRemoteView();
    return;
  }
  const defaultExpanded = rt.options.groupDefaultExpanded;
  const entry = rt.displayRows.find((r) => r.kind === 'group' && r.groupKey === groupKey);
  if (defaultExpanded !== undefined && defaultExpanded !== -1 && entry && entry.kind === 'group' && entry.depth >= defaultExpanded) {
    if (rt.expandedGroups.has(groupKey)) rt.expandedGroups.delete(groupKey);
    else rt.expandedGroups.add(groupKey);
  } else if (rt.collapsedGroups.has(groupKey)) rt.collapsedGroups.delete(groupKey);
  else rt.collapsedGroups.add(groupKey);
  hooks.rebuildDisplayRows();
  hooks.renderVisibleRows();
  hooks.emitStateChange();
}

export function setTableGroupExpanded(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  groupKey: string,
  expanded: boolean
): void {
  if (rt.remoteModel && rt.remoteModel.isGrouped()) {
    if (expanded) {
      rt.expandedRemoteGroups.add(groupKey);
      rt.remoteCollapsedGroupOverrides.delete(groupKey);
      const targetGroup = rt.remoteModel.findGroupByKey(groupKey);
      if (targetGroup && targetGroup.childCount === undefined && !rt.remoteModel.hasLoadedGroupChildren(targetGroup.path)) {
        rt.remoteModel.ensureGroupChildren(targetGroup.path, getTableRemoteQueryParams(rt), 0, 0);
      }
    } else {
      rt.expandedRemoteGroups.delete(groupKey);
      if (rt.remoteExpandAllMaxDepth !== null) {
        rt.remoteCollapsedGroupOverrides.add(groupKey);
      }
    }
    hooks.syncRemoteView();
    return;
  }
  if (expanded) {
    rt.collapsedGroups.delete(groupKey);
    rt.expandedGroups.add(groupKey);
  } else {
    rt.expandedGroups.delete(groupKey);
    rt.collapsedGroups.add(groupKey);
  }
  hooks.rebuildDisplayRows();
  hooks.renderVisibleRows();
  hooks.emitStateChange();
}

export function expandAllTableGroups(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  options?: { maxDepth?: number }
): void {
  if (rt.remoteModel && rt.remoteModel.isGrouped()) {
    rt.remoteExpandAllMaxDepth =
      options?.maxDepth !== undefined
        ? Math.max(1, Math.floor(options.maxDepth))
        : Number.POSITIVE_INFINITY;
    rt.remoteCollapsedGroupOverrides.clear();
    hooks.syncRemoteView();
    return;
  }
  if (rt.options.treeData) {
    for (const k of [...rt.collapsedGroups]) {
      if (k.startsWith('tree::')) rt.collapsedGroups.delete(k);
    }
  } else {
    rt.collapsedGroups.clear();
    if (rt.options.groupDefaultExpanded !== undefined && rt.options.groupDefaultExpanded !== -1) {
      for (const k of collectAllLocalGroupKeys(rt.processedRows, rt.groupBy, rt.messages.emptyGroup)) {
        rt.expandedGroups.add(k);
      }
    }
  }
  hooks.rebuildDisplayRows();
  hooks.renderVisibleRows();
  hooks.emitStateChange();
}

export function collapseAllTableGroups(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  if (rt.remoteModel && rt.remoteModel.isGrouped()) {
    rt.expandedRemoteGroups.clear();
    rt.remoteExpandAllMaxDepth = null;
    rt.remoteCollapsedGroupOverrides.clear();
    hooks.syncRemoteView();
    return;
  }
  if (rt.options.treeData) {
    for (const k of collectTreeParentKeys(rt.processedRows, rt.options.treeData)) {
      rt.collapsedGroups.add(k);
    }
  } else {
    rt.expandedGroups.clear();
    for (const k of collectAllLocalGroupKeys(rt.processedRows, rt.groupBy, rt.messages.emptyGroup)) {
      rt.collapsedGroups.add(k);
    }
  }
  hooks.rebuildDisplayRows();
  hooks.renderVisibleRows();
  hooks.emitStateChange();
}

export function scrollTableToRow(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  rowKey: string,
  align: 'auto' | 'top' | 'center' | 'bottom' = 'auto'
): boolean {
  const idx = findMaterializedDisplayRowIndex(
    rt.displayRows,
    (entry) => entry.kind === 'data' && getTableDisplayRowKey(rt, entry.row, entry.dataIndex) === rowKey
  );
  if (idx === -1) return false;
  const rh = getTableRowHeight(rt);
  const top = rt.rowLayout ? rt.rowLayout.getOffset(idx) : idx * rh;
  const height = rt.rowLayout ? rt.rowLayout.getHeight(idx) : rh;
  const logicalTotal = rt.rowLayout ? rt.rowLayout.totalHeight : rt.displayRows.length * rh;
  const headerOffset = rt.dom.headerWrapEl.offsetHeight || 36;
  const scrollerH = rt.dom.scrollerEl.clientHeight || 240;
  const viewH = Math.max(height, scrollerH - headerOffset);
  const maxTop = Math.max(0, logicalTotal - viewH);
  let targetTop = domScrollTopToLogical(rt.dom.scrollerEl.scrollTop, logicalTotal, scrollerH);
  if (align === 'top') {
    targetTop = top;
  } else if (align === 'center') {
    targetTop = top - (viewH - height) / 2;
  } else if (align === 'bottom') {
    targetTop = top + height - viewH;
  } else {
    if (top < targetTop) targetTop = top;
    else if (top + height > targetTop + viewH) targetTop = top + height - viewH;
  }
  const clampedLogical = Math.max(0, Math.min(maxTop, targetTop));
  rt.dom.scrollerEl.scrollTop = logicalScrollTopToDom(clampedLogical, logicalTotal, scrollerH);
  ensureVisibleTableRemoteBlocks(rt);
  hooks.renderVisibleRows(false);
  return true;
}

export function scrollTableToColumn(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  columnKey: string
): boolean {
  const visible = getTableVisibleColumns(rt);
  if (!visible.some((c) => c.key === columnKey)) return false;
  ensureTableColumnVisible(rt, columnKey, visible);
  hooks.renderHeader();
  hooks.renderVisibleRows(false);
  return true;
}

export function toggleTableRowDetail(rt: TableRuntime, hooks: TableCoordinatorHooks, rowKey: string): boolean {
  if (rt.expandedDetailKeys.has(rowKey)) rt.expandedDetailKeys.delete(rowKey);
  else rt.expandedDetailKeys.add(rowKey);
  hooks.rebuildDisplayRows();
  hooks.renderVisibleRows();
  return rt.expandedDetailKeys.has(rowKey);
}

export function ensureTableRowVisible(rt: TableRuntime, index: number): void {
  const rh = getTableRowHeight(rt);
  const top = rt.rowLayout ? rt.rowLayout.getOffset(index) : index * rh;
  const height = rt.rowLayout ? rt.rowLayout.getHeight(index) : rh;
  const bottom = top + height;
  const logicalTotal = rt.rowLayout ? rt.rowLayout.totalHeight : rt.displayRows.length * rh;
  const headerOffset = rt.dom.headerWrapEl.offsetHeight || 36;
  const scrollerH = rt.dom.scrollerEl.clientHeight || 240;
  const visibleBodyHeight = Math.max(height, scrollerH - headerOffset);
  const curLogicalTop = domScrollTopToLogical(rt.dom.scrollerEl.scrollTop, logicalTotal, scrollerH);
  let nextLogicalTop: number | null = null;
  if (top < curLogicalTop) nextLogicalTop = top;
  else if (bottom > curLogicalTop + visibleBodyHeight) nextLogicalTop = bottom - visibleBodyHeight;
  if (nextLogicalTop !== null) {
    rt.dom.scrollerEl.scrollTop = logicalScrollTopToDom(nextLogicalTop, logicalTotal, scrollerH);
  }
}

export function ensureTableColumnVisible(rt: TableRuntime, key: string, columns: TableColumn[]): void {
  const prevScrollLeft = rt.dom.scrollerEl.scrollLeft;
  const nextLeft = computeColumnScrollLeft(
    key,
    columns,
    getTableLayoutPins(rt),
    getTableDragColWidth(rt) + getTableSelectColWidth(rt),
    prevScrollLeft,
    rt.dom.scrollerEl.clientWidth,
    rt.options.dir,
    (col) => getTableColumnWidth(rt, col)
  );
  if (nextLeft !== null && nextLeft !== prevScrollLeft) {
    rt.dom.scrollerEl.scrollLeft = nextLeft;
  }
}

export function getTableExportContext(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  getConditionalFormats: () => TableConditionalFormatRule[]
): TableExportContext {
  return {
    getOptions: () => rt.options,
    getMessages: () => rt.messages,
    getVisibleColumns: () => getTableVisibleColumns(rt),
    getSelectedRows: hooks.getSelectedRows,
    getProcessedRows: () => rt.processedRows,
    isPivotActive: () => isTablePivotActive(rt),
    getPivotResult: () => rt.pivotResult,
    getPivotConfig: () => rt.pivotConfig,
    getFilteredSourceRows: () => rt.filteredSourceRows,
    getSourceColumns: () => rt.columns,
    computeUnfilteredPivot: () =>
      isTablePivotActive(rt) && rt.pivotConfig
        ? computeTablePivot(
            getOrderedTableLocalRows(rt),
            rt.columns,
            rt.pivotConfig,
            rt.sorts,
            rt.messages,
            rt.options.locale
          )
        : null,
    getConditionalFormats,
    getRemoteExportState: () => {
      if (!rt.remoteModel) return null;
      const hasActiveFilters = Boolean(
        rt.searchQuery ||
        rt.columnFilterValues.size > 0 ||
        rt.filterExpression !== null
      );
      const descriptor = getTableSelectionDescriptor(rt, hooks, true);
      const loadedEntries = getTableRemoteLoadedEntries(rt);
      return {
        isRemote: true as const,
        initialized: rt.remoteModel.isInitialized(),
        hasError: Boolean(rt.remoteModel.getLastError()),
        totalRows: rt.remoteModel.getTotalRows(),
        loadedRows: loadedEntries.map((entry) => entry.row),
        hasActiveFilters,
        selectionMode: rt.selectionMode,
        selectedCount: descriptor.selectedCount,
        selectedCountExact: descriptor.selectedCountExact !== false,
        explicitSelectedKeyCount: rt.selectedRowKeys.size,
      };
    },
    reportExportWarning: (message: string) => {
      rt.lastFailedBatch = null;
      rt.lastFailedBatchEpoch = null;
      rt.lastEditError = message;
      rt.dom.rowActionStatus.textContent = message;
      hooks.renderEditBanner();
    },
  };
}

export function renderTableRemoteExportBannerUi(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  if (!rt.dom?.remoteExportBannerEl) return;
  renderRemoteExportBanner(
    rt.dom.remoteExportBannerEl,
    rt.remoteExportJob,
    rt.messages,
    rt.options.locale,
    {
      onCancel: () => cancelTableRemoteExport(rt, hooks),
      onRetry: () => { void retryTableRemoteExport(rt, hooks); },
      onDismiss: () => dismissTableRemoteExport(rt),
    }
  );
}

export function getTableRemoteExportJobState(rt: TableRuntime): TableRemoteExportJobState | null {
  return rt.remoteExportJob ? { ...rt.remoteExportJob } : null;
}

export function dismissTableRemoteExport(rt: TableRuntime): void {
  if (rt.remoteExportAbort) {
    rt.remoteExportAbort.abort();
    rt.remoteExportAbort = null;
  }
  rt.remoteExportSeq += 1;
  rt.remoteExportJob = null;
  if (rt.dom?.remoteExportBannerEl) {
    rt.dom.remoteExportBannerEl.style.display = 'none';
    rt.dom.remoteExportBannerEl.innerHTML = '';
  }
}

export function cancelTableRemoteExport(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  silent = false
): void {
  const controller = rt.remoteExportAbort;
  rt.remoteExportAbort = null;
  rt.remoteExportSeq += 1;
  const resolve = rt.remoteExportResolver;
  rt.remoteExportResolver = null;
  controller?.abort();
  if (silent) {
    rt.remoteExportJob = null;
    renderTableRemoteExportBannerUi(rt, hooks);
    return;
  }
  if (rt.remoteExportJob) {
    rt.remoteExportJob = {
      ...rt.remoteExportJob,
      status: 'cancelled',
      message: rt.messages.remoteExportCancelled,
    };
    renderTableRemoteExportBannerUi(rt, hooks);
    hooks.announceStatus?.(rt.messages.remoteExportCancelled);
    resolve?.({ ...rt.remoteExportJob });
  }
}

export async function requestTableRemoteExport(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  opts?: {
    format?: TableRemoteExportFormat;
    scope?: TableRemoteExportScope;
    filename?: string;
  }
): Promise<TableRemoteExportJobState> {
  const hasSelection = rt.selectionMode === 'allMatching' || rt.selectedRowKeys.size > 0;
  const format = opts?.format ?? 'csv';
  const scope = opts?.scope ?? (hasSelection ? 'selected' : 'filtered');
  const filename = opts?.filename ?? rt.options.exportFilename;
  rt.lastRemoteExportArgs = { format, scope, ...(filename ? { filename } : {}) };

  // Build credential-free descriptor synchronously without triggering any block fetches
  const descriptor = getTableSelectionDescriptor(rt, hooks, false);
  const payload = buildRemoteExportRequestPayload({
    format,
    scope,
    filename,
    searchQuery: rt.searchQuery,
    columnFilters: rt.columnFilterValues,
    filterExpression: rt.filterExpression,
    sorts: rt.sorts,
    groupBy: rt.groupBy,
    pivot: rt.pivotConfig,
    visibleColumns: getTableVisibleColumns(rt),
    selection: descriptor,
    excludedRowKeys: rt.selectionMode === 'allMatching' ? rt.excludedRowKeys : [],
    totalMatchingRows: rt.remoteModel ? rt.remoteModel.getTotalRows() : rt.processedRows.length,
  });
  const scopeSummary = formatRemoteExportScopeSummary(payload, rt.messages, rt.options.locale);

  if (!rt.options.onRequestRemoteExport) {
    const errMsg = rt.messages.remoteExportFailed('onRequestRemoteExport handler is not configured.');
    rt.remoteExportJob = {
      status: 'error',
      format,
      scope,
      scopeSummary,
      percent: null,
      exportedRows: null,
      totalRows: payload.totalMatchingRows,
      message: errMsg,
      filename: filename ?? null,
    };
    renderTableRemoteExportBannerUi(rt, hooks);
    rt.options.onOperationError?.({
      operation: 'remote-export',
      reason: 'unknown',
      message: errMsg,
      retryable: false,
    });
    hooks.announceStatus?.(errMsg);
    return { ...rt.remoteExportJob };
  }

  if (rt.remoteExportAbort) {
    const prevCancel = rt.remoteExportResolver;
    rt.remoteExportResolver = null;
    rt.remoteExportAbort.abort();
    if (rt.remoteExportJob) {
      prevCancel?.({
        ...rt.remoteExportJob,
        status: 'cancelled',
        message: rt.messages.remoteExportCancelled,
      });
    }
  }

  const seq = ++rt.remoteExportSeq;
  const controller = new AbortController();
  rt.remoteExportAbort = controller;
  rt.remoteExportJob = {
    status: 'running',
    format,
    scope,
    scopeSummary,
    percent: 0,
    exportedRows: 0,
    totalRows: scope === 'selected' ? descriptor.selectedCount : payload.totalMatchingRows,
    message: null,
    filename: filename ?? null,
  };
  renderTableRemoteExportBannerUi(rt, hooks);

  const isCurrentJob = () => !rt.destroyed && seq === rt.remoteExportSeq && !controller.signal.aborted;

  return new Promise<TableRemoteExportJobState>((resolve) => {
    rt.remoteExportResolver = resolve;
    const finish = (finalJob: TableRemoteExportJobState) => {
      if (rt.remoteExportResolver === resolve) {
        rt.remoteExportResolver = null;
      }
      resolve({ ...finalJob });
    };

    Promise.resolve(
      rt.options.onRequestRemoteExport!({
        ...payload,
        signal: controller.signal,
        reportProgress: (progress) => {
          if (!isCurrentJob() || !rt.remoteExportJob) return;
          rt.remoteExportJob = {
            ...rt.remoteExportJob,
            percent:
              typeof progress.percent === 'number' && Number.isFinite(progress.percent)
                ? progress.percent
                : rt.remoteExportJob.percent,
            exportedRows:
              typeof progress.exportedRows === 'number' ? progress.exportedRows : rt.remoteExportJob.exportedRows,
            totalRows:
              typeof progress.totalRows === 'number' ? progress.totalRows : rt.remoteExportJob.totalRows,
            message: progress.message !== undefined ? progress.message : rt.remoteExportJob.message,
          };
          renderTableRemoteExportBannerUi(rt, hooks);
        },
      })
    )
      .then((res) => {
        if (!isCurrentJob()) {
          finish(
            rt.remoteExportJob ?? {
              status: 'cancelled',
              format,
              scope,
              scopeSummary,
              percent: null,
              exportedRows: null,
              totalRows: payload.totalMatchingRows,
              message: rt.messages.remoteExportCancelled,
              filename: filename ?? null,
            }
          );
          return;
        }
        rt.remoteExportAbort = null;
        const rowsCount =
          typeof res?.rowCount === 'number'
            ? res.rowCount
            : rt.remoteExportJob?.exportedRows ?? rt.remoteExportJob?.totalRows ?? null;
        const completedMsg =
          res?.message ??
          rt.messages.remoteExportCompleted(
            rowsCount !== null ? rowsCount.toLocaleString(rt.options.locale) : ''
          );
        rt.remoteExportJob = {
          ...rt.remoteExportJob!,
          status: 'completed',
          percent: 100,
          exportedRows: rowsCount,
          filename: res?.filename ?? rt.remoteExportJob?.filename ?? null,
          message: completedMsg,
        };
        renderTableRemoteExportBannerUi(rt, hooks);
        hooks.announceStatus?.(completedMsg);
        finish(rt.remoteExportJob);
      })
      .catch((err) => {
        if (!isCurrentJob()) {
          finish(
            rt.remoteExportJob ?? {
              status: 'cancelled',
              format,
              scope,
              scopeSummary,
              percent: null,
              exportedRows: null,
              totalRows: payload.totalMatchingRows,
              message: rt.messages.remoteExportCancelled,
              filename: filename ?? null,
            }
          );
          return;
        }
        rt.remoteExportAbort = null;
        const rawMsg = err instanceof Error ? err.message : String(err);
        const errText = rt.messages.remoteExportFailed(rawMsg);
        rt.remoteExportJob = {
          ...rt.remoteExportJob!,
          status: 'error',
          message: errText,
        };
        renderTableRemoteExportBannerUi(rt, hooks);
        rt.options.onOperationError?.({
          operation: 'remote-export',
          reason: 'network',
          message: errText,
          retryable: true,
          cause: err,
        });
        hooks.announceStatus?.(errText);
        finish(rt.remoteExportJob);
      });
  });
}

export async function retryTableRemoteExport(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks
): Promise<TableRemoteExportJobState> {
  return requestTableRemoteExport(rt, hooks, rt.lastRemoteExportArgs ?? undefined);
}

export function closeTableColumnProfile(
  rt: TableRuntime,
  restoreFocus = true
): void {
  const dlg = rt.columnProfileDialog;
  rt.columnProfileDialog = null;
  dlg?.close(restoreFocus);
}

export function computeTableColumnProfileForKey(
  rt: TableRuntime,
  columnKey: string
): TableColumnProfile | null {
  const col = rt.columns.find((c) => c.key === columnKey);
  if (!col) return null;
  const hasRemote = Boolean(rt.remoteModel);
  const rows = hasRemote
    ? getTableRemoteLoadedEntries(rt).map((entry) => entry.row)
    : rt.processedRows;
  return computeTableColumnProfile({
    column: col,
    rows,
    messages: rt.messages,
    locale: rt.options.locale,
    hasRemoteModel: hasRemote,
    remoteTotalRows: rt.remoteModel ? rt.remoteModel.getTotalRows() : undefined,
    isDerivedColumn: rt.calculatedColumns.some((c) => c.key === columnKey),
  });
}

export function openTableColumnProfile(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  columnKey: string,
  openerEl?: HTMLElement | null
): TableColumnProfile | null {
  const profile = computeTableColumnProfileForKey(rt, columnKey);
  if (!profile) return null;
  closeTableColumnProfile(rt, false);
  const restoreTarget =
    openerEl ??
    rt.dom.headerEl.querySelector<HTMLElement>(`[data-pt-header-menu-btn="${columnKey}"]`) ??
    rt.dom.scrollerEl;
  rt.columnProfileDialog = openColumnProfileDialog({
    rootEl: rt.dom.rootEl,
    profile,
    messages: rt.messages,
    locale: rt.options.locale,
    restoreFocusTo: restoreTarget,
    onApplyValueFilter: (entry) => {
      const filter = buildFilterFromProfileValue(profile.kind, entry);
      hooks.setColumnFilter(profile.columnKey, filter);
      hooks.announceStatus?.(
        rt.messages.profileAppliedFilterAnnouncement(profile.columnLabel, entry.label)
      );
    },
    onApplyBinFilter: (bin) => {
      const filter = buildFilterFromProfileBin(bin);
      hooks.setColumnFilter(profile.columnKey, filter);
      hooks.announceStatus?.(
        rt.messages.profileAppliedFilterAnnouncement(profile.columnLabel, bin.label)
      );
    },
    onClosed: () => {
      rt.columnProfileDialog = null;
    },
  });
  return profile;
}
