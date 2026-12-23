import { AsyncTransactionBatcher } from './async-transactions.js';
import { getTableRowRevision } from './conflict-resolution.js';
import { EditHistoryStack } from './edit-engine.js';
import { resolveTableMessages, type ResolvedTableMessages } from './messages.js';
import { attachCellRangeDrag } from './pointer-range.js';
import { normalizePivotConfig } from './pivot-panel.js';
import { RemoteRowModel } from './remote-row-model.js';
import { serializeRemoteQueryParams } from './remote-view.js';
import { getTableRowKey } from './row-model.js';
import { createTableDomScaffold, ensureTableBaseStyles } from './table-dom-scaffold.js';
import { syncTableScrollShadows } from './table-scroll-shadows.js';
import {
  addTableRow,
  announceTableStatus,
  applyTableTransaction,
  cancelTableCellEdit,
  cancelTableCrossValidation,
  cancelTableRowEdit,
  clearTableEditBanner,
  closeTableConflictDialog,
  closeTableEditHistory,
  commitTableAsyncTransactionBatch,
  commitTableBulkRowEditChanges,
  commitTableCellChanges,
  commitTableRowEdit,
  configureTableEditHistoryLog,
  deleteTableRows,
  discardTableDrafts,
  flashTableCells,
  focusFirstInvalidTableCell,
  getInvalidTableDraftCells,
  getTableDraftChanges,
  getTableEditHistoryEntries,
  getTableValidationErrors,
  openTableConflictResolver,
  openTableEditHistory,
  redoTableEdit,
  renderTableDraftBarUi,
  renderTableEditBannerUi,
  resetTableEditStateForDatasetReplacement,
  resolveTableSaveConflicts,
  retryLastFailedTableEdit,
  runTableCrossValidation,
  saveTableDrafts,
  stageTableDraftChange,
  stageTableDraftChanges,
  startTableCellEdit,
  startTableRowEdit,
  undoTableEdit,
  undoTableEditHistoryEntry,
  writeTableClipboardText,
} from './table-editing-coordinator.js';
import {
  buildTablePrintHtmlForScope,
  downloadTableCsv,
  downloadTableXlsx,
  exportTableCsv,
  exportTableXlsx,
} from './table-export-helpers.js';
import { handleTableKeyDown, handleTablePaste } from './table-keyboard.js';
import {
  applyTableThemeAndDensity,
  createTableRuntimeState,
  destroyActiveCellEditor,
  getTableVisibleColumns,
  isTablePivotActive,
  recomputeTableFlexWidths,
  runTableCellCleanups,
  type TableCoordinatorHooks,
  type TableRuntime,
} from './table-runtime.js';
import {
  addTableCellRange,
  applyTableBulkPreview,
  cancelTableBulkPreview,
  clearTableSelectedCells,
  clearTableSelection,
  closeTableFindReplace,
  copyTableSelectionToTsv,
  emitTableSelectionChange,
  enforceTableSelectionRules,
  fillTableDown,
  fillTableRange,
  fillTableRight,
  getTableSelectedCellRange,
  getTableSelectedCount,
  getTableSelectedRangeData,
  getTableSelectedRowKeys,
  getTableSelectedRows,
  getTableSelectionDescriptor,
  getTableSelectionSummary,
  isTableRowSelected,
  openTableFindReplace,
  pasteTableTsv,
  previewTableFillDirection,
  previewTableFillRange,
  previewTablePasteTsv,
  previewTableReplaceScoped,
  recomputeTableFindMatches,
  replaceTableAll,
  replaceTableNext,
  resetTableAllMatchingOnFilter,
  selectAllTableMatching,
  setTableCellRange,
  setTableCellRanges,
  setTableFindQuery,
  setTableSelectedRowKeys,
  smartFillTableSelection,
  stepTableFind,
  toggleTableGroupSelection,
  toggleTableRowSelectionByKey,
  updateTableBulkPreviewCell,
  updateTableFindStatus,
  updateTableSelectionSummary,
} from './table-selection-find-coordinator.js';
import {
  normalizeRestoredTableState,
  validateTableState,
  type TableStateValidationMode,
  type TableStateValidationResult,
} from './state-validation.js';
import {
  applyTableStatePatch,
  clearAllTableFilters,
  fitTableColumnToContent,
  fitTableColumnsToContent,
  fitTableColumnsToViewport,
  getTablePaginationInfo,
  getTableStateSnapshot,
  moveTableColumn,
  moveTableFocusedRow,
  moveTableRow,
  moveTableRowTo,
  reconcileTablePaginationOptions,
  renderTablePinnedRecordsUi,
  resolveTableColumnsState,
  setTableCalculatedColumns,
  setTableColumnFilter,
  setTableColumnGroupCollapsed,
  setTableColumnOrder,
  setTableColumnPin,
  setTableColumnVisibility,
  setTableColumnWidth,
  setTableConditionalFormats,
  setTableFilterExpression,
  setTableGroupBy,
  setTablePage,
  setTablePageSize,
  setTablePinnedRowKeys,
  setTablePivotConfig,
  setTableSearchQuery,
  setTableSorts,
  toggleTableColumnGroup,
  updateTableRowActionButtons,
} from './table-state-columns-coordinator.js';
import { mergeColumnOrderKeys, syncColumnPinDefinitions } from './table-state-helpers.js';
import {
  buildTableControlsUi,
  closeTableContextMenu,
  closeTablePopups,
  getTableKeyboardContext,
  openTableContextMenu,
  openTableFilterPopover,
  openTableHeaderMenu,
  renderTableHeaderUi,
  renderTableVisibleRowsUi,
  syncTablePanelsUi,
  syncTablePivotPanel,
} from './table-ui-wiring-coordinator.js';
import {
  buildTableDisplayRowsForPage,
  cancelTableRemoteExport,
  closeTableColumnProfile,
  closeTablePivotDrill,
  collapseAllTableGroups,
  computeTableColumnProfileForKey,
  drillIntoTablePivotCell,
  ensureTableColumnVisible,
  ensureTableRowVisible,
  expandAllTableGroups,
  focusTableDisplayIndex,
  getTableActivePivotDrill,
  getTableExportContext,
  getTableRemoteExportJobState,
  getTableRemoteQueryParams,
  getTableRemoteStats,
  handleTableScrollEvent,
  openTableColumnProfile,
  rebuildTableDisplayRows,
  rebuildTableRowLayout,
  recomputeTableRows,
  renderTablePaginationUi,
  renderTableTotalsRowUi,
  requestTableRemoteExport,
  retryTableRemoteExport,
  scrollTableToColumn,
  scrollTableToRow,
  setTableGroupExpanded,
  syncTableFocusedIndexFromKey,
  syncTableRemoteView,
  toggleTableGroup,
  toggleTableRowDetail,
  updateTableCountText,
} from './table-view-coordinator.js';
import type {
  TableAsyncTransactionResult,
  TableBulkChangePreview,
  TableCalculatedColumn,
  TableCellChange,
  TableCellCoords,
  TableCellRange,
  TableColumn,
  TableColumnFilter,
  TableColumnProfile,
  TableConditionalFormatRule,
  TableConflictResolutionChoice,
  TableCsvExportOptions,
  TableDraftCellChange,
  TableEditHistoryEntry,
  TableFilterExpression,
  TableOptions,
  TablePaginationInfo,
  TablePinPosition,
  TablePivotConfig,
  TablePivotDrillResult,
  TablePrintExportOptions,
  TableRangeData,
  TableRecordConflict,
  TableRemoteExportFormat,
  TableRemoteExportJobState,
  TableRemoteExportScope,
  TableReplaceApplyResult,
  TableReplaceOptions,
  TableReplacePreview,
  TableRow,
  TableRowTransaction,
  TableSelectionDescriptor,
  TableSelectionSummary,
  TableSideBarPanelId,
  TableSort,
  TableState,
  TableValidationError,
  TableXlsxExportOptions,
} from './types.js';

export class Table {
  private rt: TableRuntime;
  private resizeObserver: ResizeObserver | null = null;
  private hooks: TableCoordinatorHooks;

  constructor(container: HTMLElement, options: TableOptions) {
    const messages = resolveTableMessages(options.messages);
    const scaffold = createTableDomScaffold(messages);
    const asyncBatcher = new AsyncTransactionBatcher(
      () => this.rt.options.asyncTransactionWaitMs ?? 50,
      (merged, queue) => commitTableAsyncTransactionBatch(this.rt, this.hooks, merged, queue)
    );
    this.rt = createTableRuntimeState(container, options, scaffold, asyncBatcher, new EditHistoryStack());
    this.rt.messages = messages;
    configureTableEditHistoryLog(this.rt);
    this.hooks = this.createHooks();

    this.hooks.resolveColumns();
    this.rt.columnOrder = this.rt.columns.map((c) => c.key);
    for (const col of this.rt.columns) {
      if (col.hidden) this.rt.hiddenColumns.add(col.key);
      if (col.pinned === 'left' || col.pinned === 'right') this.rt.pinnedColumns.set(col.key, col.pinned);
    }
    if (options.initialState) {
      const check = this.validateState(options.initialState, 'patch');
      if (check.valid) applyTableStatePatch(this.rt, this.hooks, options.initialState, false);
      else {
        this.rt.options.onOperationError?.({
          operation: 'state-restore',
          reason: 'validation',
          message: check.firstError ?? this.rt.messages.unsupportedViewVersion,
          retryable: false,
        });
      }
    }
    if (options.state) {
      const check = this.validateState(options.state, 'patch');
      if (check.valid) applyTableStatePatch(this.rt, this.hooks, options.state, false);
      else {
        this.rt.options.onOperationError?.({
          operation: 'state-restore',
          reason: 'validation',
          message: check.firstError ?? this.rt.messages.unsupportedViewVersion,
          retryable: false,
        });
      }
    }

    applyTableThemeAndDensity(this.rt);
    if (options.remoteRowSource) {
      this.rt.remoteModel = new RemoteRowModel(options.remoteRowSource, () => {
        if (!this.rt.destroyed) this.hooks.syncRemoteView();
      });
    }
    container.appendChild(this.rt.dom.rootEl);
    ensureTableBaseStyles(this.rt.dom.rootEl);
    this.rt.dom.scrollerEl.addEventListener('scroll', this.handleScroll, { passive: true });
    this.rt.dom.scrollerEl.addEventListener('keydown', this.handleKeyDown);
    this.rt.dom.scrollerEl.addEventListener('paste', this.handlePaste);

    const dragHandle = attachCellRangeDrag({
      viewportEl: this.rt.dom.viewportEl,
      scrollerEl: this.rt.dom.scrollerEl,
      headerWrapEl: this.rt.dom.headerWrapEl,
      isEditing: () => Boolean(this.rt.editingCell || this.rt.rowEditSession),
      onDragRange: (start, current, additive) => {
        if (additive) {
          if (start.rowKey === current.rowKey && start.columnKey === current.columnKey) {
            this.addCellRange(start, current);
          } else {
            const existing = this.rt.cellRanges;
            if (existing.length > 0) {
              this.setCellRanges([...existing.slice(0, -1), { start, end: current }]);
            } else {
              this.addCellRange(start, current);
            }
          }
        } else {
          this.setCellRange(start, current);
        }
      },
    });
    this.rt.shouldSuppressCellClick = dragHandle.shouldSuppressClick;
    this.rt.dragControllerCleanup = dragHandle.destroy;

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        const w = this.rt.dom.scrollerEl.clientWidth;
        const h = this.rt.dom.scrollerEl.clientHeight;
        if (w === this.rt.lastObservedWidth && h === this.rt.lastObservedHeight) return;
        const widthChanged = w !== this.rt.lastObservedWidth;
        this.rt.lastObservedWidth = w;
        this.rt.lastObservedHeight = h;
        if (widthChanged) {
          recomputeTableFlexWidths(this.rt);
          this.hooks.renderHeader();
          this.hooks.renderTotalsRow();
        }
        syncTableScrollShadows(this.rt.dom.scrollerEl);
        this.hooks.renderVisibleRows();
      });
      this.resizeObserver.observe(this.rt.dom.scrollerEl);
    }

    this.hooks.buildControls();
    if (this.rt.remoteModel) {
      const params = getTableRemoteQueryParams(this.rt);
      this.rt.lastRemoteQuerySig = serializeRemoteQueryParams(params);
      this.rt.remoteModel.invalidateAndReset(params);
      this.hooks.syncRemoteView();
    } else {
      this.hooks.recomputeRows();
      this.hooks.renderHeader();
      this.hooks.renderVisibleRows();
    }
    this.hooks.syncPanels();
  }

  private createHooks(): TableCoordinatorHooks {
    return {
      getState: () => this.getState(),
      getPaginationInfo: () => this.getPaginationInfo(),
      setPage: (p) => this.setPage(p),
      setPageSize: (ps) => this.setPageSize(ps),
      retryRemote: () => this.retryRemote(),
      resolveColumns: () => resolveTableColumnsState(this.rt),
      syncColumnOrderWithColumns: () => {
        this.rt.columnOrder = mergeColumnOrderKeys(this.rt.columns, this.rt.columnOrder);
      },
      recomputeRows: () => recomputeTableRows(this.rt, this.hooks),
      rebuildDisplayRows: () => rebuildTableDisplayRows(this.rt, this.hooks),
      getDisplayRowsForPage: (pageIndex, pageSize, sourceIndexMap) =>
        buildTableDisplayRowsForPage(this.rt, pageIndex, pageSize, sourceIndexMap),
      rebuildRowLayout: () => rebuildTableRowLayout(this.rt),
      renderHeader: () => renderTableHeaderUi(this.rt, this.hooks),
      renderVisibleRows: (updatePins = true) => renderTableVisibleRowsUi(this.rt, this.hooks, updatePins),
      renderTotalsRow: () => renderTableTotalsRowUi(this.rt, this.hooks),
      renderPagination: () => renderTablePaginationUi(this.rt, this.hooks),
      renderEditBanner: () => renderTableEditBannerUi(this.rt, this.hooks),
      clearEditBanner: () => clearTableEditBanner(this.rt),
      renderDraftBar: () => renderTableDraftBarUi(this.rt, this.hooks),
      announceStatus: (text) => announceTableStatus(this.rt, text),
      writeClipboardText: (text, focusTarget) =>
        writeTableClipboardText(this.rt, this.hooks, text, focusTarget),
      renderPinnedRecords: () => renderTablePinnedRecordsUi(this.rt),
      syncPanels: () => syncTablePanelsUi(this.rt, this.hooks),
      syncPivotPanel: () => syncTablePivotPanel(this.rt, this.hooks),
      syncRemoteView: () => syncTableRemoteView(this.rt, this.hooks),
      syncFocusedIndexFromKey: () => syncTableFocusedIndexFromKey(this.rt),
      buildControls: () => buildTableControlsUi(this.rt, this.hooks),
      closePopups: () => closeTablePopups(this.rt),
      emitStateChange: () => {
        if (this.rt.options.onStateChange) this.rt.options.onStateChange(this.getState());
        for (const listener of this.rt.stateListeners) listener(this.getState());
      },
      emitSelectionChange: () => emitTableSelectionChange(this.rt, this.hooks),
      emitFilterChange: () => {
        const filters: Record<string, TableColumnFilter> = {};
        for (const [k, v] of this.rt.columnFilterValues.entries()) filters[k] = structuredClone(v);
        this.rt.options.onFilterChange?.(filters, this.rt.searchQuery);
        this.hooks.emitStateChange();
      },
      updateSelectionSummary: () => updateTableSelectionSummary(this.rt, this.hooks),
      updateRowActionButtons: () => updateTableRowActionButtons(this.rt),
      updateCountText: () => updateTableCountText(this.rt, this.hooks),
      updateFindStatus: () => updateTableFindStatus(this.rt),
      recomputeFindMatches: (ann) => recomputeTableFindMatches(this.rt, this.hooks, ann),
      setFindQuery: (q) => this.setFindQuery(q),
      findNext: () => this.findNext(),
      findPrevious: () => this.findPrevious(),
      resetAllMatchingSelectionOnFilterChange: () => resetTableAllMatchingOnFilter(this.rt, this.hooks),
      setRows: (rows) => this.setRows(rows),
      setSorts: (sorts) => this.setSorts(sorts),
      setGroupBy: (gb) => this.setGroupBy(gb),
      setColumnFilter: (k, f) => this.setColumnFilter(k, f),
      setFilterExpression: (ex) => this.setFilterExpression(ex),
      clearAllFilters: () => this.clearAllFilters(),
      setSideBarPanel: (p) => this.setSideBarPanel(p),
      setPivotConfig: (cfg) => this.setPivotConfig(cfg),
      drillIntoPivotCell: (rk, ck, openerEl) =>
        Boolean(drillIntoTablePivotCell(this.rt, this.hooks, rk, ck, openerEl)),
      setColumnWidth: (k, w) => this.setColumnWidth(k, w),
      fitColumnToContent: (k) => this.fitColumnToContent(k),
      fitColumnsToContent: () => this.fitColumnsToContent(),
      fitColumnsToViewport: () => this.fitColumnsToViewport(),
      setColumnVisibility: (k, v) => this.setColumnVisibility(k, v),
      moveColumn: (k, i) => this.moveColumn(k, i),
      setColumnPin: (k, p) => this.setColumnPin(k, p),
      setPinnedRowKeys: (keys) => this.setPinnedRowKeys(keys),
      selectAllMatching: () => this.selectAllMatching(),
      clearSelection: () => this.clearSelection(),
      getSelectedCount: () => this.getSelectedCount(),
      getSelectedRows: () => this.getSelectedRows(),
      getSelectedRowKeys: () => this.getSelectedRowKeys(),
      isRowSelected: (rk) => this.isRowSelected(rk),
      setFocusedRowKey: (rk) => this.setFocusedRowKey(rk),
      setCellRange: (a, f) => this.setCellRange(a, f),
      addCellRange: (a, f) => this.addCellRange(a, f),
      setCellRanges: (r) => this.setCellRanges(r),
      getSelectedCellRange: () => this.getSelectedCellRange(),
      commitCellChanges: (c, rec = true) => this.commitCellChanges(c, rec),
      commitBulkRowEditChanges: (c) => commitTableBulkRowEditChanges(this.rt, this.hooks, c),
      retryLastFailedEdit: () => this.retryLastFailedEdit(),
      undoEdit: () => this.undoEdit(),
      redoEdit: () => this.redoEdit(),
      clearSelectedCells: () => this.clearSelectedCells(),
      copySelectionToTsv: (inc) => this.copySelectionToTsv(inc),
      pasteTsv: (t) => this.pasteTsv(t),
      fillDown: () => this.fillDown(),
      fillRight: () => this.fillRight(),
      smartFillDown: () => this.smartFill('down'),
      smartFillRight: () => this.smartFill('right'),
      fillRange: (src, tgt) => fillTableRange(this.rt, this.hooks, src, tgt),
      stageDraftChange: (rk, ck, val) => stageTableDraftChange(this.rt, this.hooks, rk, ck, val),
      stageDraftChanges: (changes) => stageTableDraftChanges(this.rt, this.hooks, changes),
      saveDrafts: () => this.saveDrafts(),
      discardDrafts: () => this.discardDrafts(),
      openConflictResolver: () => this.openConflictResolver(),
      runCrossValidation: () => runTableCrossValidation(this.rt, this.hooks),
      startCellEdit: (rk, ck, ch) => this.startCellEdit(rk, ck, ch),
      cancelCellEdit: () => this.cancelCellEdit(),
      startRowEdit: (rk, ck) => this.startRowEdit(rk, ck),
      cancelRowEdit: () => this.cancelRowEdit(),
      commitRowEdit: () => this.commitRowEdit(),
      focusFirstInvalidCell: (opts) => this.focusFirstInvalidCell(opts),
      addRow: (r) => this.addRow(r),
      deleteRows: (keys) => this.deleteRows(keys),
      focusDisplayIndex: (i, ext) => focusTableDisplayIndex(this.rt, this.hooks, i, ext),
      ensureRowVisible: (i) => ensureTableRowVisible(this.rt, i),
      ensureColumnVisible: (k, cols) => ensureTableColumnVisible(this.rt, k, cols),
      toggleGroup: (gk) => toggleTableGroup(this.rt, this.hooks, gk),
      toggleColumnGroup: (gid) => this.toggleColumnGroup(gid),
      expandAllGroups: (opts) => this.expandAllGroups(opts),
      collapseAllGroups: () => this.collapseAllGroups(),
      setGroupExpanded: (gk, exp) => this.setGroupExpanded(gk, exp),
      toggleRowDetail: (rk) => this.toggleRowDetail(rk),
      toggleRowSelectionByKey: (rk, chk, shift) => toggleTableRowSelectionByKey(this.rt, this.hooks, rk, chk, shift),
      toggleGroupSelection: (rows, chk) => toggleTableGroupSelection(this.rt, this.hooks, rows, chk),
      moveFocusedRow: (dir) => moveTableFocusedRow(this.rt, this.hooks, dir),
      moveRowTo: (s, t) => this.moveRowTo(s, t),
      openFilterPopover: (ck, el) => openTableFilterPopover(this.rt, this.hooks, ck, el),
      openHeaderMenu: (ck, el, coords) => openTableHeaderMenu(this.rt, this.hooks, ck, el, coords),
      openContextMenu: (ev, row, rk, col) => openTableContextMenu(this.rt, this.hooks, ev, row, rk, col),
      openEditHistory: () => openTableEditHistory(this.rt, this.hooks),
      downloadCsv: () => {
        if (this.rt.remoteModel && this.rt.options.onRequestRemoteExport) {
          void this.requestRemoteExport({ format: 'csv' });
          return;
        }
        downloadTableCsv(this.getExportContext());
      },
      getCalcColumnsHost: () => this,
      createChildTable: (childContainer, opts) => new Table(childContainer, opts),
    };
  }

  private replaceRemoteModel(nextSource: TableOptions['remoteRowSource']): void {
    this.rt.remoteModel?.destroy();
    this.rt.remoteModel = null;
    this.rt.lastRemoteQuerySig = null;
    this.rt.expandedRemoteGroups.clear();
    this.rt.remoteExpandedGroupSpans = [];
    this.rt.remoteExpandAllMaxDepth = null;
    this.rt.remoteCollapsedGroupOverrides.clear();
    this.rt.dom.remoteBannerEl.style.display = 'none';
    this.rt.dom.remoteBannerEl.innerHTML = '';
    cancelTableRemoteExport(this.rt, this.hooks, true);
    this.rt.selectionMode = 'explicit';
    this.rt.selectedRowKeys.clear();
    this.rt.excludedRowKeys.clear();
    this.rt.lastSelectedRowKey = null;
    this.rt.activeCell = null;
    this.rt.rangeAnchor = null;
    this.rt.cellRanges = [];
    this.rt.focusedRowKey = null;
    this.rt.focusedDisplayIndex = -1;
    this.rt.dom.scrollerEl.scrollTop = 0;
    if (nextSource) {
      this.rt.remoteModel = new RemoteRowModel(nextSource, () => {
        if (!this.rt.destroyed) this.hooks.syncRemoteView();
      });
    }
  }

  update(nextOptions: TableOptions): void {
    const rowsChanged =
      nextOptions.rows !== this.rt.options.rows &&
      nextOptions.rows !== this.rt.lastExternalRows;
    if (rowsChanged) this.rt.lastExternalRows = nextOptions.rows;
    const effectiveOptions = rowsChanged
      ? nextOptions
      : { ...nextOptions, rows: this.rt.options.rows };
    const remoteSourceChanged = effectiveOptions.remoteRowSource !== this.rt.options.remoteRowSource;
    const datasetChanged = rowsChanged || remoteSourceChanged;
    const prevPagination = this.rt.options.pagination;
    if (effectiveOptions.groupBy !== this.rt.options.groupBy) {
      this.rt.groupBy = Array.isArray(effectiveOptions.groupBy) ? [...effectiveOptions.groupBy] : effectiveOptions.groupBy;
    }
    if (effectiveOptions.calculatedColumns !== this.rt.options.calculatedColumns) {
      this.rt.calculatedColumns = structuredClone(effectiveOptions.calculatedColumns ?? []);
    }
    if (effectiveOptions.conditionalFormats !== this.rt.options.conditionalFormats) {
      this.rt.conditionalFormats = structuredClone(effectiveOptions.conditionalFormats ?? []);
    }
    if (effectiveOptions.pivot !== this.rt.options.pivot) {
      this.rt.pivotConfig = effectiveOptions.pivot ? normalizePivotConfig(effectiveOptions.pivot) : null;
    }
    if (typeof effectiveOptions.sideBar === 'object' && effectiveOptions.sideBar?.defaultPanel !== undefined && !this.rt.sideBarActivePanel) {
      this.rt.sideBarActivePanel = effectiveOptions.sideBar.defaultPanel ?? null;
    }
    this.rt.options = effectiveOptions;
    if (remoteSourceChanged) {
      this.replaceRemoteModel(effectiveOptions.remoteRowSource);
    }
    this.rt.messages = resolveTableMessages(effectiveOptions.messages);
    configureTableEditHistoryLog(this.rt);
    this.rt.dom.scrollerEl.setAttribute('aria-label', this.rt.messages.gridLabel);
    this.rt.dom.pinnedRecordsEl.setAttribute('aria-label', this.rt.messages.pinnedRecords);
    const hadDrafts = datasetChanged ? resetTableEditStateForDatasetReplacement(this.rt, this.hooks) : false;
    resolveTableColumnsState(this.rt, Boolean(effectiveOptions.columns));
    this.hooks.syncColumnOrderWithColumns();
    if (effectiveOptions.columns && !effectiveOptions.state?.hiddenColumns) {
      for (const col of this.rt.columns) {
        if (col.hidden === true) this.rt.hiddenColumns.add(col.key);
        else if (col.hidden === false) this.rt.hiddenColumns.delete(col.key);
      }
    }
    if (effectiveOptions.columns && !effectiveOptions.state?.pinnedColumns) {
      syncColumnPinDefinitions(this.rt.columns, this.rt.pinnedColumns);
    }
    if (effectiveOptions.state) {
      const check = this.validateState(effectiveOptions.state, 'patch');
      if (check.valid) applyTableStatePatch(this.rt, this.hooks, effectiveOptions.state, false);
      else {
        this.rt.options.onOperationError?.({
          operation: 'state-restore',
          reason: 'validation',
          message: check.firstError ?? this.rt.messages.unsupportedViewVersion,
          retryable: false,
        });
      }
    }
    reconcileTablePaginationOptions(this.rt, prevPagination, effectiveOptions.pagination);
    const selectionChanged = enforceTableSelectionRules(this.rt);
    applyTableThemeAndDensity(this.rt);
    this.hooks.buildControls();
    this.hooks.recomputeRows();
    if (datasetChanged) this.hooks.renderDraftBar();
    this.hooks.renderHeader();
    this.hooks.renderVisibleRows();
    this.hooks.renderTotalsRow();
    this.hooks.syncPanels();
    if (selectionChanged) this.hooks.emitSelectionChange();
    if (hadDrafts) this.rt.options.onDraftsChange?.([]);
  }

  setRows(rows: TableRow[]): void {
    const hadDrafts = resetTableEditStateForDatasetReplacement(this.rt, this.hooks);
    this.rt.lastExternalRows = rows;
    this.rt.options = { ...this.rt.options, rows };
    this.hooks.resolveColumns();
    this.hooks.syncColumnOrderWithColumns();
    const selectionChanged = enforceTableSelectionRules(this.rt);
    this.hooks.recomputeRows();
    this.hooks.renderDraftBar();
    this.hooks.renderHeader();
    this.hooks.renderVisibleRows();
    this.hooks.renderTotalsRow();
    this.hooks.syncPanels();
    if (selectionChanged) this.hooks.emitSelectionChange();
    if (hadDrafts) this.rt.options.onDraftsChange?.([]);
  }

  /**
   * Replaces active column definitions in place without resetting loaded or remote row state.
   * Pin precedence mirrors `hidden`: `'left'`/`'right'` pins, `false` or `null` unpins, and omitted preserves existing pins.
   */
  setColumns(columns: TableColumn[]): void {
    this.rt.options = { ...this.rt.options, columns };
    resolveTableColumnsState(this.rt, true);
    this.hooks.syncColumnOrderWithColumns();
    for (const col of this.rt.columns) {
      if (col.hidden === true) this.rt.hiddenColumns.add(col.key);
      else if (col.hidden === false) this.rt.hiddenColumns.delete(col.key);
    }
    syncColumnPinDefinitions(this.rt.columns, this.rt.pinnedColumns);
    this.rt.findDirty = true;
    this.hooks.buildControls();
    this.hooks.recomputeRows();
    this.hooks.renderHeader();
    this.hooks.renderVisibleRows();
    this.hooks.renderTotalsRow();
    this.hooks.syncPanels();
    this.hooks.emitStateChange();
  }

  applyTransaction(tx: TableRowTransaction): { added: number; updated: number; removed: number } {
    return applyTableTransaction(this.rt, this.hooks, tx);
  }
  applyTransactionAsync(tx: TableRowTransaction): Promise<TableAsyncTransactionResult> {
    return this.rt.asyncBatcher.enqueue(tx);
  }
  flushAsyncTransactions(): TableAsyncTransactionResult | null { return this.rt.asyncBatcher.flush(); }
  flashCells(
    cells: Array<{ rowKey: string; columnKey: string; direction?: 'up' | 'down' | 'neutral' }>,
    durationMs = 900
  ): void {
    flashTableCells(this.rt, this.hooks, cells, durationMs);
  }

  setPage(page: number): void { setTablePage(this.rt, this.hooks, page); }
  setPageSize(pageSize: number): void { setTablePageSize(this.rt, this.hooks, pageSize); }
  getPaginationInfo(): TablePaginationInfo { return getTablePaginationInfo(this.rt); }
  refreshRemote(): void {
    if (!this.rt.remoteModel) return;
    this.rt.dom.scrollerEl.scrollTop = 0;
    const params = getTableRemoteQueryParams(this.rt);
    this.rt.lastRemoteQuerySig = serializeRemoteQueryParams(params);
    this.rt.remoteModel.invalidateAndReset(params);
    this.hooks.syncRemoteView();
  }
  retryRemote(): void {
    if (!this.rt.remoteModel) return;
    this.rt.remoteModel.retryFailed(getTableRemoteQueryParams(this.rt));
    this.hooks.syncRemoteView();
  }
  getRemoteStats() { return getTableRemoteStats(this.rt); }
  getState(): TableState { return getTableStateSnapshot(this.rt); }
  getPivotConfig(): TablePivotConfig | null { return this.rt.pivotConfig ? normalizePivotConfig(this.rt.pivotConfig) : null; }
  isPivotActive(): boolean { return isTablePivotActive(this.rt); }
  setPivotConfig(config: TablePivotConfig | null): void { setTablePivotConfig(this.rt, this.hooks, config); }

  validateState(state: unknown, mode: TableStateValidationMode = 'patch'): TableStateValidationResult {
    const baseKeys =
      this.rt.baseColumns.length > 0 ? this.rt.baseColumns.map((column) => column.key) : undefined;
    const activeCalcKeys =
      this.rt.calculatedColumns.length > 0 ? this.rt.calculatedColumns.map((column) => column.key) : undefined;
    return validateTableState(state, {
      mode,
      baseColumnKeys: baseKeys,
      activeCalculatedColumnKeys: activeCalcKeys,
      messages: this.rt.messages,
    });
  }

  restoreState(state: unknown): TableStateValidationResult {
    const check = this.validateState(state, 'restore');
    if (!check.valid) {
      this.rt.options.onOperationError?.({
        operation: 'state-restore',
        reason: 'validation',
        message: check.firstError ?? this.rt.messages.unsupportedViewVersion,
        retryable: false,
      });
      return check;
    }
    const normalized = normalizeRestoredTableState(state as TableState, {
      columnOrder: this.rt.baseColumns.map((column) => column.key),
    });
    this.setState(normalized);
    return check;
  }

  setState(patch: Partial<TableState>): void {
    const check = this.validateState(patch, 'patch');
    if (!check.valid) {
      this.rt.options.onOperationError?.({
        operation: 'state-restore',
        reason: 'validation',
        message: check.firstError ?? this.rt.messages.unsupportedViewVersion,
        retryable: false,
      });
      return;
    }
    const selectionReset = applyTableStatePatch(this.rt, this.hooks, patch, false);
    this.hooks.buildControls();
    this.hooks.recomputeRows();
    this.hooks.renderHeader();
    this.hooks.renderVisibleRows();
    this.hooks.renderTotalsRow();
    if (selectionReset) this.hooks.emitSelectionChange();
    this.hooks.emitStateChange();
  }

  getCalculatedColumns(): TableCalculatedColumn[] { return structuredClone(this.rt.calculatedColumns); }
  getConditionalFormats(): TableConditionalFormatRule[] { return structuredClone(this.rt.conditionalFormats); }
  setConditionalFormats(rules: TableConditionalFormatRule[]): void { setTableConditionalFormats(this.rt, this.hooks, rules); }
  getMessages(): Readonly<ResolvedTableMessages> { return { ...this.rt.messages }; }
  getCalculatedColumnErrors(): ReadonlyMap<string, string> { return new Map(this.rt.calculatedColumnErrors); }

  /** Replace formulas atomically. An entry in the returned map indicates a rejected change. */
  setCalculatedColumns(definitions: TableCalculatedColumn[]): ReadonlyMap<string, string> {
    return setTableCalculatedColumns(this.rt, definitions, (patch) => this.setState(patch));
  }

  setSorts(sorts: TableSort[]): void { setTableSorts(this.rt, this.hooks, sorts); }
  setSearchQuery(query: string): void { setTableSearchQuery(this.rt, this.hooks, query); }
  setFilterExpression(expression: TableFilterExpression | null): void { setTableFilterExpression(this.rt, this.hooks, expression); }
  setGroupBy(groupBy: string | string[] | undefined): void { setTableGroupBy(this.rt, this.hooks, groupBy); }
  setSideBarPanel(panel: TableSideBarPanelId | null): void {
    this.rt.sideBarActivePanel = panel;
    this.hooks.syncPanels();
  }
  clearAllFilters(): void { clearAllTableFilters(this.rt, this.hooks); }
  setColumnFilter(key: string, filter: TableColumnFilter | null): void { setTableColumnFilter(this.rt, this.hooks, key, filter); }
  setColumnOrder(order: string[]): void { setTableColumnOrder(this.rt, this.hooks, order); }
  moveColumn(key: string, toIndex: number): void { moveTableColumn(this.rt, this.hooks, key, toIndex); }
  setColumnWidth(key: string, width: number): void { setTableColumnWidth(this.rt, this.hooks, key, width); }
  fitColumnsToContent(): void { fitTableColumnsToContent(this.rt, this.hooks); }
  fitColumnToContent(key: string): void { fitTableColumnToContent(this.rt, this.hooks, key); }
  fitColumnsToViewport(): void { fitTableColumnsToViewport(this.rt, this.hooks); }
  setPinnedRowKeys(keys: string[]): void { setTablePinnedRowKeys(this.rt, this.hooks, keys); }
  moveRow(rowKey: string, direction: 'up' | 'down'): boolean { return moveTableRow(this.rt, this.hooks, rowKey, direction); }
  moveRowTo(sourceRowKey: string, targetRowKey: string): boolean { return moveTableRowTo(this.rt, this.hooks, sourceRowKey, targetRowKey); }
  setColumnVisibility(key: string, visible: boolean): void { setTableColumnVisibility(this.rt, this.hooks, key, visible); }
  setColumnPin(key: string, pin: TablePinPosition): void { setTableColumnPin(this.rt, this.hooks, key, pin); }
  toggleColumnGroup(groupId: string): boolean { return toggleTableColumnGroup(this.rt, this.hooks, groupId); }
  setColumnGroupCollapsed(groupId: string, collapsed: boolean): void { setTableColumnGroupCollapsed(this.rt, this.hooks, groupId, collapsed); }
  scrollToRow(rowKey: string, align: 'auto' | 'top' | 'center' | 'bottom' = 'auto'): boolean {
    return scrollTableToRow(this.rt, this.hooks, rowKey, align);
  }
  scrollToColumn(columnKey: string): boolean {
    return scrollTableToColumn(this.rt, this.hooks, columnKey);
  }
  expandAllGroups(options?: { maxDepth?: number }): void { expandAllTableGroups(this.rt, this.hooks, options); }
  collapseAllGroups(): void { collapseAllTableGroups(this.rt, this.hooks); }
  setGroupExpanded(groupKey: string, expanded: boolean): void { setTableGroupExpanded(this.rt, this.hooks, groupKey, expanded); }

  setSelectedRowKeys(keys: string[]): void { setTableSelectedRowKeys(this.rt, this.hooks, keys); }
  getSelectedRowKeys(): string[] { return getTableSelectedRowKeys(this.rt); }
  selectAllMatching(): void { selectAllTableMatching(this.rt, this.hooks); }
  clearSelection(): void { clearTableSelection(this.rt, this.hooks); }
  isRowSelected(rowKey: string): boolean { return isTableRowSelected(this.rt, rowKey); }
  getSelectedCount(): number { return getTableSelectedCount(this.rt); }
  getSelectionDescriptor(): TableSelectionDescriptor { return getTableSelectionDescriptor(this.rt, this.hooks); }
  setFocusedRowKey(key: string | null): void {
    this.rt.focusedRowKey = key;
    this.hooks.syncFocusedIndexFromKey();
    if (key === null) {
      this.rt.activeCell = null;
      this.rt.rangeAnchor = null;
      this.rt.cellRanges = [];
      this.hooks.updateSelectionSummary();
    } else if (this.rt.focusedDisplayIndex >= 0) {
      const visibleCols = getTableVisibleColumns(this.rt);
      const currentCol = this.rt.activeCell?.columnKey;
      const colKey =
        currentCol && visibleCols.some((c) => c.key === currentCol)
          ? currentCol
          : visibleCols[0]?.key;
      if (colKey) {
        const nextCell: TableCellCoords = { rowKey: key, columnKey: colKey };
        this.rt.activeCell = nextCell;
        this.rt.rangeAnchor = nextCell;
        this.rt.cellRanges = [{ start: nextCell, end: nextCell }];
        this.hooks.updateSelectionSummary();
      }
    }
    if (this.rt.focusedDisplayIndex >= 0) this.hooks.ensureRowVisible(this.rt.focusedDisplayIndex);
    this.hooks.renderVisibleRows();
    this.hooks.emitStateChange();
  }
  subscribeState(listener: (state: TableState) => void): () => void {
    this.rt.stateListeners.add(listener);
    return () => this.rt.stateListeners.delete(listener);
  }
  getFocusedRowKey(): string | null { return this.rt.focusedRowKey; }
  toggleRowDetail(rowKey: string): boolean { return toggleTableRowDetail(this.rt, this.hooks, rowKey); }

  private getExportContext() {
    return getTableExportContext(this.rt, this.hooks, () => this.getConditionalFormats());
  }
  exportCsv(options?: TableCsvExportOptions): string { return exportTableCsv(this.getExportContext(), options); }
  exportXlsx(options?: TableXlsxExportOptions): Uint8Array { return exportTableXlsx(this.getExportContext(), options); }
  downloadXlsx(filename = 'pallattu-table.xlsx', options?: TableXlsxExportOptions): Uint8Array {
    return downloadTableXlsx(this.getExportContext(), filename, options);
  }
  buildPrintHtml(
    title = this.rt.messages.exportTitle,
    scope: 'filtered' | 'selected' | 'all' = 'filtered',
    options?: TablePrintExportOptions
  ): string {
    return buildTablePrintHtmlForScope(this.getExportContext(), title, scope, options);
  }
  requestRemoteExport(opts?: {
    format?: TableRemoteExportFormat;
    scope?: TableRemoteExportScope;
    filename?: string;
  }): Promise<TableRemoteExportJobState> {
    return requestTableRemoteExport(this.rt, this.hooks, opts);
  }
  cancelRemoteExport(): void { cancelTableRemoteExport(this.rt, this.hooks); }
  retryRemoteExport(): Promise<TableRemoteExportJobState> { return retryTableRemoteExport(this.rt, this.hooks); }
  getRemoteExportJobState(): TableRemoteExportJobState | null { return getTableRemoteExportJobState(this.rt); }
  drillIntoPivotCell(rowKey: string | null, columnKey: string): Promise<TablePivotDrillResult | null> | null {
    return drillIntoTablePivotCell(this.rt, this.hooks, rowKey, columnKey);
  }
  closePivotDrillDown(): void { closeTablePivotDrill(this.rt, true, this.hooks); }
  getActivePivotDrill(): TablePivotDrillResult | null { return getTableActivePivotDrill(this.rt); }

  resize(): void { this.hooks.renderVisibleRows(); }

  destroy(): void {
    closeTableContextMenu(this.rt);
    closeTablePopups(this.rt);
    cancelTableRemoteExport(this.rt, this.hooks, true);
    closeTableColumnProfile(this.rt, false);
    closeTablePivotDrill(this.rt, false);
    if (this.rt.flashTimer !== null) {
      clearTimeout(this.rt.flashTimer);
      this.rt.flashTimer = null;
    }
    this.rt.asyncBatcher.destroy();
    this.rt.stateListeners.clear();
    this.rt.destroyed = true;
    this.rt.dataEpoch += 1;
    this.rt.activeDraftSaveId = null;
    this.rt.savingDrafts = false;
    this.rt.lastFailedBatch = null;
    this.rt.lastFailedBatchEpoch = null;
    this.rt.lastOperationRetry = null;
    this.rt.lastOperationFocusTarget = null;
    this.rt.lastEditError = null;
    this.rt.lastEditErrorRawMessage = false;
    this.rt.lastEditOperation = null;
    this.rt.cellCommitTracks.clear();
    this.rt.remoteModel?.destroy();
    this.rt.remoteModel = null;
    this.rt.fillDragCleanup?.();
    this.rt.fillDragCleanup = null;
    cancelTableBulkPreview(this.rt, this.hooks);
    closeTableConflictDialog(this.rt, false);
    closeTableEditHistory(this.rt, false);
    cancelTableCrossValidation(this.rt);
    destroyActiveCellEditor(this.rt);
    runTableCellCleanups(this.rt);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.rt.dragControllerCleanup?.();
    this.rt.dragControllerCleanup = null;
    this.rt.dom.scrollerEl.removeEventListener('scroll', this.handleScroll);
    this.rt.dom.scrollerEl.removeEventListener('keydown', this.handleKeyDown);
    this.rt.dom.scrollerEl.removeEventListener('paste', this.handlePaste);
    this.rt.dom.rootEl.remove();
  }

  getRows(): TableRow[] { return this.rt.options.rows; }
  get canUndoEdit(): boolean { return this.rt.editHistory.canUndo; }
  get canRedoEdit(): boolean { return this.rt.editHistory.canRedo; }
  getDraftChanges(): TableDraftCellChange[] { return getTableDraftChanges(this.rt); }
  getInvalidDraftCells(): TableDraftCellChange[] { return getInvalidTableDraftCells(this.rt); }
  getValidationErrors(): TableValidationError[] { return getTableValidationErrors(this.rt); }
  validateDrafts(): Promise<TableValidationError[]> {
    return runTableCrossValidation(this.rt, this.hooks);
  }
  focusFirstInvalidCell(options?: { startEdit?: boolean }): TableCellCoords | null {
    return focusFirstInvalidTableCell(this.rt, this.hooks, options);
  }
  hasDraftChanges(): boolean { return this.rt.draftChanges.size > 0; }
  getRowRevision(row: TableRow, rowKey?: string): string | number | null {
    const resolvedKey = rowKey ?? getTableRowKey(this.rt.options, row, Math.max(0, this.rt.options.rows.indexOf(row)));
    return getTableRowRevision(this.rt.options, row, resolvedKey);
  }
  getSaveConflicts(): TableRecordConflict[] {
    return this.rt.pendingConflicts.map((c) => ({
      ...c,
      fields: c.fields.map((f) => ({ ...f })),
    }));
  }
  openConflictResolver(): void { openTableConflictResolver(this.rt, this.hooks); }
  resolveSaveConflicts(
    resolutions?: Record<string, TableConflictResolutionChoice>,
    retrySave = false
  ) {
    return resolveTableSaveConflicts(this.rt, this.hooks, resolutions, retrySave);
  }
  discardDrafts(): void { discardTableDrafts(this.rt, this.hooks); }
  async saveDrafts() { return saveTableDrafts(this.rt, this.hooks); }
  startCellEdit(rowKey: string, columnKey: string, initialChar?: string): boolean {
    return startTableCellEdit(this.rt, this.hooks, rowKey, columnKey, initialChar);
  }
  cancelCellEdit(): void { cancelTableCellEdit(this.rt, this.hooks); }
  getEditingRowKey(): string | null { return this.rt.rowEditSession?.rowKey ?? null; }
  startRowEdit(rowKey: string, columnKey?: string): boolean {
    return startTableRowEdit(this.rt, this.hooks, rowKey, columnKey);
  }
  cancelRowEdit(): void { cancelTableRowEdit(this.rt, this.hooks); }
  async commitRowEdit(): Promise<boolean> { return commitTableRowEdit(this.rt, this.hooks); }
  async addRow(row?: TableRow): Promise<TableRow | null> { return addTableRow(this.rt, this.hooks, row); }
  async deleteRows(rowKeys?: string[]): Promise<number> { return deleteTableRows(this.rt, this.hooks, rowKeys); }
  async commitCellChanges(changes: TableCellChange[], recordHistory = true): Promise<boolean> {
    return commitTableCellChanges(this.rt, this.hooks, changes, recordHistory);
  }
  async retryLastFailedEdit(): Promise<boolean> { return retryLastFailedTableEdit(this.rt, this.hooks); }
  async undoEdit(): Promise<boolean> { return undoTableEdit(this.rt, this.hooks); }
  async redoEdit(): Promise<boolean> { return redoTableEdit(this.rt, this.hooks); }

  setCellRange(anchor: TableCellCoords, focus: TableCellCoords): void { setTableCellRange(this.rt, this.hooks, anchor, focus); }
  addCellRange(anchor: TableCellCoords, focus: TableCellCoords): void { addTableCellRange(this.rt, this.hooks, anchor, focus); }
  setCellRanges(ranges: TableCellRange[]): void { setTableCellRanges(this.rt, this.hooks, ranges); }
  getCellRanges(): TableCellRange[] { return this.rt.cellRanges.map((r) => ({ start: { ...r.start }, end: { ...r.end } })); }
  getSelectedCellRange(): TableCellCoords[] { return getTableSelectedCellRange(this.rt); }
  getSelectionSummary(): TableSelectionSummary { return getTableSelectionSummary(this.rt, this.hooks); }
  getSelectedRangeData(override?: { rowKeys?: string[]; columnKeys?: string[] }): TableRangeData {
    return getTableSelectedRangeData(this.rt, this.hooks, override);
  }
  copySelectionToTsv(includeHeaders = false): string { return copyTableSelectionToTsv(this.rt, this.hooks, includeHeaders); }
  async clearSelectedCells(): Promise<boolean> { return clearTableSelectedCells(this.rt, this.hooks); }
  async pasteTsv(text: string): Promise<{ applied: number; rejected: string[] }> { return pasteTableTsv(this.rt, this.hooks, text); }
  async fillDown(): Promise<boolean> { return fillTableDown(this.rt, this.hooks); }
  async fillRight(): Promise<boolean> { return fillTableRight(this.rt, this.hooks); }
  async smartFill(direction: 'down' | 'right' = 'down'): Promise<boolean> {
    return smartFillTableSelection(this.rt, this.hooks, direction);
  }
  async smartFillDown(): Promise<boolean> { return smartFillTableSelection(this.rt, this.hooks, 'down'); }
  async smartFillRight(): Promise<boolean> { return smartFillTableSelection(this.rt, this.hooks, 'right'); }
  previewPasteTsv(text: string): TableBulkChangePreview { return previewTablePasteTsv(this.rt, text); }
  previewFillDown(): TableBulkChangePreview { return previewTableFillDirection(this.rt, 'down'); }
  previewFillRight(): TableBulkChangePreview { return previewTableFillDirection(this.rt, 'right'); }
  previewFillRange(sourceRange: TableCellRange, targetRange: TableCellRange): TableBulkChangePreview {
    return previewTableFillRange(this.rt, sourceRange, targetRange);
  }
  getPendingBulkPreview(): TableBulkChangePreview | null { return this.rt.pendingBulkPreview; }
  updateBulkPreviewCell(itemId: string, rawValue: string): TableBulkChangePreview | null {
    return updateTableBulkPreviewCell(this.rt, itemId, rawValue);
  }
  async applyBulkPreview(): Promise<{ applied: number; rejected: string[] }> {
    return applyTableBulkPreview(this.rt, this.hooks);
  }
  cancelBulkPreview(): void { cancelTableBulkPreview(this.rt, this.hooks); }
  getSelectedRows(): TableRow[] { return getTableSelectedRows(this.rt); }

  getSearchQuery(): string { return this.rt.searchInputEl?.value ?? this.rt.searchQuery; }
  /** Sets the find-in-results query (case-insensitive, matches formatted cell text) and jumps to the first match. */
  setFindQuery(query: string): number { return setTableFindQuery(this.rt, this.hooks, query); }
  findNext(): boolean { return stepTableFind(this.rt, this.hooks, 1); }
  findPrevious(): boolean { return stepTableFind(this.rt, this.hooks, -1); }
  getFindState(): { query: string; matchCount: number; activeIndex: number } {
    if (this.rt.findQuery && this.rt.findDirty) recomputeTableFindMatches(this.rt, this.hooks, true);
    return { query: this.rt.findQuery, matchCount: this.rt.findMatches.length, activeIndex: this.rt.findIndex };
  }
  /** Opens the scoped Find and Replace panel with optional initial options. */
  openFindReplace(initial?: Partial<TableReplaceOptions>): void {
    openTableFindReplace(this.rt, this.hooks, initial);
  }
  /** Closes the scoped Find and Replace panel and optionally restores focus. */
  closeFindReplace(restoreFocus = true): void {
    closeTableFindReplace(this.rt, this.hooks, restoreFocus);
  }
  /** Computes a dry-run preview of scoped replacements without modifying rows. */
  previewReplace(options?: Partial<TableReplaceOptions>): TableReplacePreview {
    return previewTableReplaceScoped(this.rt, options);
  }
  /** Applies the next applicable replacement in scope and advances to the following match. */
  replaceNext(options?: Partial<TableReplaceOptions>): Promise<TableReplaceApplyResult> {
    return replaceTableNext(this.rt, this.hooks, options);
  }
  /** Applies all applicable replacements in scope as a single atomic undoable operation. */
  replaceAll(options?: Partial<TableReplaceOptions>): Promise<TableReplaceApplyResult> {
    return replaceTableAll(this.rt, this.hooks, options);
  }
  /** Computes statistics and frequent/interval distributions for a column over the current result set. */
  profileColumn(columnKey: string): TableColumnProfile | null {
    return computeTableColumnProfileForKey(this.rt, columnKey);
  }
  /** Opens the accessible Column Profile modal with one-click filter actions. */
  openColumnProfile(columnKey: string): TableColumnProfile | null {
    return openTableColumnProfile(this.rt, this.hooks, columnKey);
  }
  /** Closes the active Column Profile dialog and optionally restores focus. */
  closeColumnProfile(restoreFocus = true): void {
    closeTableColumnProfile(this.rt, restoreFocus);
  }
  /** Returns recent reviewable edit history entries (most recent first, with redacted fields applied). */
  getEditHistory(): TableEditHistoryEntry[] {
    return getTableEditHistoryEntries(this.rt);
  }
  /** Opens the accessible modal reviewing recent edits, pending saves, failures, and undo controls. */
  openEditHistory(): void {
    openTableEditHistory(this.rt, this.hooks);
  }
  /** Closes the reviewable edit history modal and optionally restores focus. */
  closeEditHistory(restoreFocus = true): void {
    closeTableEditHistory(this.rt, restoreFocus);
  }
  /** Reverts an eligible committed edit batch from the reviewable history log in one step. */
  undoEditHistoryEntry(entryId: string): Promise<boolean> {
    return undoTableEditHistoryEntry(this.rt, this.hooks, entryId);
  }

  private handleScroll = (): void => { handleTableScrollEvent(this.rt, this.hooks); };
  private handlePaste = (event: ClipboardEvent): void => { handleTablePaste(event, getTableKeyboardContext(this.rt, this.hooks)); };
  private handleKeyDown = (event: KeyboardEvent): void => { handleTableKeyDown(event, getTableKeyboardContext(this.rt, this.hooks)); };
}

/** @deprecated Use `Table` instead. */
export { Table as PallattuTable };
