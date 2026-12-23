import type { AsyncTransactionBatcher } from './async-transactions.js';
import type { BulkPreviewDialogHandle } from './bulk-preview-dialog.js';
import type { ColumnProfileDialogHandle } from './column-profile-dialog.js';
import type { ConflictDialogHandle } from './conflict-dialog.js';
import { EditHistoryLog } from './edit-history-log.js';
import type { EditHistoryDialogHandle } from './edit-history-dialog.js';
import type { PivotDrillDialogHandle } from './pivot-drill-dialog.js';
import { buildColumnGroupConfigMap, resolveVisibleColumnsForGroupState } from './column-groups.js';
import { computeFlexColumnWidths } from './column-sizing.js';
import type { ConditionalFormatContext } from './conditional-format.js';
import type { EditHistoryStack } from './edit-engine.js';
import { resolveTableMessages, type ResolvedTableMessages } from './messages.js';
import { PIVOT_KEY_FIELD, type TablePivotResult } from './pivot-engine.js';
import { normalizePivotConfig } from './pivot-panel.js';
import type { RemoteRowModel } from './remote-row-model.js';
import { forEachMaterializedDisplayRow, type RemoteExpandedGroupSpan } from './remote-view.js';
import type { RowEditSession } from './row-editing.js';
import type { RowHeightLayout } from './row-heights.js';
import { clampColumnWidth, getTableRowKey, type DisplayRow } from './row-model.js';
import type { TableDomScaffold } from './table-dom-scaffold.js';
import type { CellCommitTrack } from './table-editing-helpers.js';
import type { TableFindMatch } from './table-find.js';
import { orderLocalRowsByKeys } from './table-state-helpers.js';
import type {
  TableBulkChangePreview,
  TableCalculatedColumn,
  TableCellChange,
  TableCellCoords,
  TableCellEditorInstance,
  TableCellRange,
  TableColumn,
  TableColumnFilter,
  TableConditionalFormatRule,
  TableDraftCellChange,
  TableEditHistorySource,
  TableFilterExpression,
  TableOptions,
  TableOperationKind,
  TablePaginationInfo,
  TablePinPosition,
  TablePivotConfig,
  TablePivotDrillResult,
  TableRecordConflict,
  TableRemoteExportFormat,
  TableRemoteExportJobState,
  TableRemoteExportScope,
  TableReplaceScope,
  TableRow,
  TableRowSelectionMode,
  TableSelectionMode,
  TableSideBarPanelId,
  TableSort,
  TableState,
  TableValidationError,
} from './types.js';

export interface ActiveCellEditorSession {
  rowKey: string;
  columnKey: string;
  instance: TableCellEditorInstance & {
    reposition?: () => void;
    setPopupVisible?: (visible: boolean) => void;
  };
  hadFocus: boolean;
  selectionStart: number | null;
  selectionEnd: number | null;
}

export interface TableRuntime {
  container: HTMLElement;
  dom: TableDomScaffold;
  options: TableOptions;
  lastExternalRows: TableRow[];
  messages: ResolvedTableMessages;
  columns: TableColumn[];
  baseColumns: TableColumn[];
  calculatedColumns: TableCalculatedColumn[];
  calculatedColumnErrors: Map<string, string>;
  conditionalFormats: TableConditionalFormatRule[];
  conditionalFormatCtx: ConditionalFormatContext | null;
  columnOrder: string[];
  columnWidths: Map<string, number>;
  computedFlexWidths: Map<string, number>;
  columnMaxValues: Map<string, number>;
  hiddenColumns: Set<string>;
  collapsedColumnGroups: Set<string>;
  pinnedRowKeys: Set<string>;
  rowOrder: string[];
  rowActionButtons: HTMLButtonElement[];
  pinnedRecordsSignature: string;
  pinnedColumns: Map<string, 'left' | 'right'>;
  columnFilterValues: Map<string, TableColumnFilter>;
  selectedRowKeys: Set<string>;
  selectionMode: TableSelectionMode;
  excludedRowKeys: Set<string>;
  lastSelectedRowKey: string | null;
  focusedRowKey: string | null;
  focusedDisplayIndex: number;
  activeCell: TableCellCoords | null;
  rangeAnchor: TableCellCoords | null;
  cellRanges: TableCellRange[];
  fillPreviewCellKeys: Set<string>;
  fillDragCleanup: (() => void) | null;
  dragControllerCleanup: (() => void) | null;
  shouldSuppressCellClick: () => boolean;
  editingCell: TableCellCoords | null;
  editingInitialChar: string | undefined;
  activeEditorSession: ActiveCellEditorSession | null;
  isRerenderingViewport: boolean;
  rowEditSession: RowEditSession | null;
  editHistory: EditHistoryStack;
  editHistoryLog: EditHistoryLog;
  editHistoryDialog: EditHistoryDialogHandle | null;
  pendingEditHistorySource: TableEditHistorySource | null;
  draftChanges: Map<string, TableDraftCellChange>;
  draftRevisions: Map<string, number>;
  draftRevisionSeq: number;
  draftSaveSeq: number;
  activeDraftSaveId: number | null;
  lastDraftStatusText: string | null;
  lastAnnouncedStatus: string | null;
  savingDrafts: boolean;
  lastFailedBatch: TableCellChange[] | null;
  lastFailedBatchEpoch: number | null;
  lastEditError: string | null;
  lastEditErrorRawMessage: boolean;
  lastEditOperation: TableOperationKind | null;
  lastOperationRetry: (() => Promise<unknown>) | null;
  lastOperationFocusTarget: HTMLElement | null;
  activeCellCleanups: Array<() => void>;
  sorts: TableSort[];
  searchQuery: string;
  filterExpression: TableFilterExpression | null;
  groupBy: string | string[] | undefined;
  processedRows: TableRow[];
  displayRows: DisplayRow[];
  collapsedGroups: Set<string>;
  expandedGroups: Set<string>;
  expandedDetailKeys: Set<string>;
  contextMenuClose: (() => void) | null;
  filterPopoverClose: (() => void) | null;
  headerMenuClose: (() => void) | null;
  sideBarActivePanel: TableSideBarPanelId | null;
  deleteSelectedBtn: HTMLButtonElement | null;
  flashedCells: Map<string, 'up' | 'down' | 'neutral'>;
  flashTimer: ReturnType<typeof setTimeout> | null;
  asyncBatcher: AsyncTransactionBatcher;
  pivotConfig: TablePivotConfig | null;
  pivotPanelOpen: boolean;
  pivotResult: TablePivotResult | null;
  activePivotDrill: TablePivotDrillResult | null;
  pivotDrillDialog: PivotDrillDialogHandle | null;
  pivotDrillAbort: AbortController | null;
  pivotDrillSeq: number;
  columnProfileDialog: ColumnProfileDialogHandle | null;
  filteredSourceRows: TableRow[];
  pivotLiveStatus: string;
  searchInputEl: HTMLInputElement | null;
  findQuery: string;
  findMatches: TableFindMatch[];
  findIndex: number;
  findDirty: boolean;
  findStatusEl: HTMLElement | null;
  findReplaceOpen: boolean;
  findReplaceQuery: string;
  findReplaceWith: string;
  findReplaceScope: TableReplaceScope;
  findReplaceColumnKey: string | undefined;
  findReplaceMatchCase: boolean;
  findReplaceWholeCell: boolean;
  destroyed: boolean;
  dataEpoch: number;
  commitSeq: number;
  currentPage: number;
  pageSize: number;
  lastScrollLeft: number;
  lastObservedWidth: number;
  lastObservedHeight: number;
  remoteModel: RemoteRowModel | null;
  lastRemoteQuerySig: string | null;
  expandedRemoteGroups: Set<string>;
  remoteExpandedGroupSpans: RemoteExpandedGroupSpan[];
  remoteExpandAllMaxDepth: number | null;
  remoteCollapsedGroupOverrides: Set<string>;
  rowLayout: RowHeightLayout | null;
  appliedThemeProps: string[];
  cellCommitTracks: Map<string, CellCommitTrack>;
  pendingBulkPreview: TableBulkChangePreview | null;
  bulkPreviewDialog: BulkPreviewDialogHandle | null;
  bulkPreviewResolver: ((result: { applied: number; rejected: string[] }) => void) | null;
  pendingConflicts: TableRecordConflict[];
  conflictDialog: ConflictDialogHandle | null;
  externalValidationErrors: Map<string, string>;
  externalValidationList: TableValidationError[];
  validationSeq: number;
  validationAbort: AbortController | null;
  remoteExportJob: TableRemoteExportJobState | null;
  remoteExportAbort: AbortController | null;
  remoteExportResolver: ((job: TableRemoteExportJobState) => void) | null;
  lastRemoteExportArgs: {
    format: TableRemoteExportFormat;
    scope: TableRemoteExportScope;
    filename?: string;
  } | null;
  remoteExportSeq: number;
  stateListeners: Set<(state: TableState) => void>;
}

export interface TableCoordinatorHooks {
  getState: () => TableState;
  getPaginationInfo: () => TablePaginationInfo;
  setPage: (page: number) => void;
  setPageSize: (pageSize: number) => void;
  retryRemote: () => void;
  resolveColumns: () => void;
  syncColumnOrderWithColumns: () => void;
  recomputeRows: () => void;
  rebuildDisplayRows: () => void;
  getDisplayRowsForPage?: (pageIndex: number, pageSize: number, sourceIndexMap?: Map<TableRow, number>) => DisplayRow[];
  rebuildRowLayout: () => void;
  renderHeader: () => void;
  renderVisibleRows: (updatePins?: boolean) => void;
  renderTotalsRow: () => void;
  renderPagination: () => void;
  renderEditBanner: () => void;
  clearEditBanner: () => void;
  renderDraftBar: () => void;
  announceStatus?: (text: string | null) => void;
  writeClipboardText?: (text: string, focusTarget?: HTMLElement | null) => Promise<boolean>;
  renderPinnedRecords: () => void;
  syncPanels: () => void;
  syncPivotPanel: () => void;
  syncRemoteView: () => void;
  syncFocusedIndexFromKey: () => void;
  buildControls: () => void;
  closePopups: () => void;
  emitStateChange: () => void;
  emitSelectionChange: () => void;
  emitFilterChange: () => void;
  updateSelectionSummary: () => void;
  updateRowActionButtons: () => void;
  updateCountText: () => void;
  updateFindStatus: () => void;
  recomputeFindMatches: (announce: boolean) => void;
  setFindQuery: (query: string) => number;
  findNext: () => boolean;
  findPrevious: () => boolean;
  resetAllMatchingSelectionOnFilterChange: () => void;
  setRows: (rows: TableRow[]) => void;
  setSorts: (sorts: TableSort[]) => void;
  setGroupBy: (groupBy: string | string[] | undefined) => void;
  setColumnFilter: (key: string, filter: TableColumnFilter | null) => void;
  setFilterExpression: (expression: TableFilterExpression | null) => void;
  clearAllFilters: () => void;
  setSideBarPanel: (panel: TableSideBarPanelId | null) => void;
  setPivotConfig: (config: TablePivotConfig | null) => void;
  drillIntoPivotCell?: (rowKey: string | null, columnKey: string, openerEl?: HTMLElement | null) => boolean;
  setColumnWidth: (key: string, width: number) => void;
  fitColumnToContent: (key: string) => void;
  fitColumnsToContent: () => void;
  fitColumnsToViewport: () => void;
  setColumnVisibility: (key: string, visible: boolean) => void;
  moveColumn: (key: string, toIndex: number) => void;
  setColumnPin: (key: string, pin: TablePinPosition) => void;
  setPinnedRowKeys: (keys: string[]) => void;
  selectAllMatching: () => void;
  clearSelection: () => void;
  getSelectedCount: () => number;
  getSelectedRows: () => TableRow[];
  getSelectedRowKeys: () => string[];
  isRowSelected: (rowKey: string) => boolean;
  setFocusedRowKey: (key: string | null) => void;
  setCellRange: (anchor: TableCellCoords, focus: TableCellCoords) => void;
  addCellRange: (anchor: TableCellCoords, focus: TableCellCoords) => void;
  setCellRanges: (ranges: TableCellRange[]) => void;
  getSelectedCellRange: () => TableCellCoords[];
  commitCellChanges: (changes: TableCellChange[], recordHistory?: boolean) => Promise<boolean>;
  commitBulkRowEditChanges: (changes: TableCellChange[]) => Promise<{ applied: number; rejected: string[] }>;
  retryLastFailedEdit: () => Promise<boolean>;
  undoEdit: () => Promise<boolean>;
  redoEdit: () => Promise<boolean>;
  clearSelectedCells: () => Promise<boolean>;
  copySelectionToTsv: (includeHeaders?: boolean) => string;
  pasteTsv: (text: string) => Promise<{ applied: number; rejected: string[] }>;
  fillDown: () => Promise<boolean>;
  fillRight: () => Promise<boolean>;
  smartFillDown: () => Promise<boolean>;
  smartFillRight: () => Promise<boolean>;
  fillRange: (sourceRange: TableCellRange, targetRange: TableCellRange) => Promise<boolean>;
  stageDraftChange: (rowKey: string, columnKey: string, nextValue: unknown) => void;
  stageDraftChanges: (changes: TableCellChange[]) => number;
  saveDrafts: () => Promise<{
    savedRowKeys: string[];
    rejectedRows: Record<string, string>;
    validationErrors: number;
    conflicts?: TableRecordConflict[];
  }>;
  discardDrafts: () => void;
  openConflictResolver?: () => void;
  runCrossValidation?: () => Promise<TableValidationError[]>;
  startCellEdit: (rowKey: string, columnKey: string, initialChar?: string) => boolean;
  cancelCellEdit: () => void;
  startRowEdit: (rowKey: string, columnKey?: string) => boolean;
  cancelRowEdit: () => void;
  commitRowEdit: () => Promise<boolean>;
  focusFirstInvalidCell?: (options?: { startEdit?: boolean }) => TableCellCoords | null;
  addRow: (row?: TableRow) => Promise<TableRow | null>;
  deleteRows: (rowKeys?: string[]) => Promise<number>;
  focusDisplayIndex: (index: number, extendRange?: boolean) => void;
  ensureRowVisible: (index: number) => void;
  ensureColumnVisible: (key: string, columns: TableColumn[]) => void;
  toggleGroup: (groupKey: string) => void;
  toggleColumnGroup: (groupId: string) => boolean;
  expandAllGroups: (options?: { maxDepth?: number }) => void;
  collapseAllGroups: () => void;
  setGroupExpanded: (groupKey: string, expanded: boolean) => void;
  toggleRowDetail: (rowKey: string) => boolean;
  toggleRowSelectionByKey: (rowKey: string, checked: boolean, shiftKey?: boolean) => void;
  toggleGroupSelection: (groupRows: TableRow[], checked: boolean) => void;
  moveFocusedRow: (direction: 'up' | 'down') => void;
  moveRowTo: (sourceRowKey: string, targetRowKey: string) => boolean;
  openFilterPopover: (colKey: string, anchorEl: HTMLElement) => void;
  openHeaderMenu: (colKey: string, anchorEl: HTMLElement, coords?: { x: number; y: number }) => void;
  openContextMenu: (ev: MouseEvent, row: TableRow, rowKey: string, column: TableColumn) => void;
  openEditHistory?: () => void;
  downloadCsv: () => void;
  getCalcColumnsHost: () => unknown;
  createChildTable: (container: HTMLElement, opts: TableOptions) => { destroy: () => void };
}

export function createTableRuntimeState(
  container: HTMLElement,
  options: TableOptions,
  dom: TableDomScaffold,
  asyncBatcher: AsyncTransactionBatcher,
  editHistory: EditHistoryStack
): TableRuntime {
  let pageSize = 50;
  let currentPage = 0;
  if (typeof options.pagination === 'object' && options.pagination !== null) {
    if (typeof options.pagination.pageSize === 'number' && options.pagination.pageSize > 0) {
      pageSize = Math.floor(options.pagination.pageSize);
    }
    if (typeof options.pagination.currentPage === 'number' && options.pagination.currentPage >= 0) {
      currentPage = Math.floor(options.pagination.currentPage);
    }
  }
  return {
    container,
    dom,
    options,
    lastExternalRows: options.rows,
    messages: resolveTableMessages(options.messages),
    columns: [],
    baseColumns: [],
    calculatedColumns: structuredClone(options.calculatedColumns ?? []),
    calculatedColumnErrors: new Map(),
    conditionalFormats: structuredClone(options.conditionalFormats ?? []),
    conditionalFormatCtx: null,
    columnOrder: [],
    columnWidths: new Map(),
    computedFlexWidths: new Map(),
    columnMaxValues: new Map(),
    hiddenColumns: new Set(),
    collapsedColumnGroups: new Set(
      (options.columnGroups ?? []).filter((g) => g.defaultCollapsed).map((g) => g.id)
    ),
    pinnedRowKeys: new Set(),
    rowOrder: [],
    rowActionButtons: [],
    pinnedRecordsSignature: '',
    pinnedColumns: new Map(),
    columnFilterValues: new Map(),
    selectedRowKeys: new Set(),
    selectionMode: 'explicit',
    excludedRowKeys: new Set(),
    lastSelectedRowKey: null,
    focusedRowKey: null,
    focusedDisplayIndex: -1,
    activeCell: null,
    rangeAnchor: null,
    cellRanges: [],
    fillPreviewCellKeys: new Set(),
    fillDragCleanup: null,
    dragControllerCleanup: null,
    shouldSuppressCellClick: () => false,
    editingCell: null,
    editingInitialChar: undefined,
    activeEditorSession: null,
    isRerenderingViewport: false,
    rowEditSession: null,
    editHistory,
    editHistoryLog: new EditHistoryLog({
      maxEntries: options.editHistory?.maxEntries,
      redactColumns: options.editHistory?.redactColumns,
      redactValue: options.editHistory?.redactValue,
      redactedPlaceholder: resolveTableMessages(options.messages).editHistoryRedactedPlaceholder,
      onChange: options.onEditHistoryChange,
    }),
    editHistoryDialog: null,
    pendingEditHistorySource: null,
    draftChanges: new Map(),
    draftRevisions: new Map(),
    draftRevisionSeq: 0,
    draftSaveSeq: 0,
    activeDraftSaveId: null,
    lastDraftStatusText: null,
    lastAnnouncedStatus: null,
    savingDrafts: false,
    lastFailedBatch: null,
    lastFailedBatchEpoch: null,
    lastEditError: null,
    lastEditErrorRawMessage: false,
    lastEditOperation: null,
    lastOperationRetry: null,
    lastOperationFocusTarget: null,
    activeCellCleanups: [],
    sorts: [],
    searchQuery: '',
    filterExpression: null,
    groupBy: Array.isArray(options.groupBy) ? [...options.groupBy] : options.groupBy,
    processedRows: [],
    displayRows: [],
    collapsedGroups: new Set(),
    expandedGroups: new Set(),
    expandedDetailKeys: new Set(),
    contextMenuClose: null,
    filterPopoverClose: null,
    headerMenuClose: null,
    sideBarActivePanel:
      typeof options.sideBar === 'object' && options.sideBar?.defaultPanel ? options.sideBar.defaultPanel : null,
    deleteSelectedBtn: null,
    flashedCells: new Map(),
    flashTimer: null,
    asyncBatcher,
    pivotConfig: options.pivot ? normalizePivotConfig(options.pivot) : null,
    pivotPanelOpen: false,
    pivotResult: null,
    activePivotDrill: null,
    pivotDrillDialog: null,
    pivotDrillAbort: null,
    pivotDrillSeq: 0,
    columnProfileDialog: null,
    filteredSourceRows: [],
    pivotLiveStatus: '',
    searchInputEl: null,
    findQuery: '',
    findMatches: [],
    findIndex: -1,
    findDirty: false,
    findStatusEl: null,
    findReplaceOpen: false,
    findReplaceQuery: '',
    findReplaceWith: '',
    findReplaceScope: 'filtered',
    findReplaceColumnKey: undefined,
    findReplaceMatchCase: false,
    findReplaceWholeCell: false,
    destroyed: false,
    dataEpoch: 0,
    commitSeq: 0,
    currentPage,
    pageSize,
    lastScrollLeft: 0,
    lastObservedWidth: -1,
    lastObservedHeight: -1,
    remoteModel: null,
    lastRemoteQuerySig: null,
    expandedRemoteGroups: new Set(),
    remoteExpandedGroupSpans: [],
    remoteExpandAllMaxDepth: null,
    remoteCollapsedGroupOverrides: new Set(),
    rowLayout: null,
    appliedThemeProps: [],
    cellCommitTracks: new Map(),
    pendingBulkPreview: null,
    bulkPreviewDialog: null,
    bulkPreviewResolver: null,
    pendingConflicts: [],
    conflictDialog: null,
    externalValidationErrors: new Map(),
    externalValidationList: [],
    validationSeq: 0,
    validationAbort: null,
    remoteExportJob: null,
    remoteExportAbort: null,
    remoteExportResolver: null,
    lastRemoteExportArgs: null,
    remoteExportSeq: 0,
    stateListeners: new Set(),
  };
}

export function isTableSelectable(options: TableOptions): boolean {
  return Boolean(options.selectable);
}

export function getTableRowSelectionMode(options: TableOptions): TableRowSelectionMode {
  if (options.selectable === 'single' || options.rowSelectionMode === 'single') return 'single';
  return 'multiple';
}

export function isTableRowSelectable(rt: TableRuntime, row: TableRow, dataIndex: number): boolean {
  if (!rt.options.isRowSelectable) return true;
  return Boolean(rt.options.isRowSelectable(row, dataIndex));
}

export function isTablePivotActive(rt: TableRuntime): boolean {
  return Boolean(!rt.remoteModel && rt.pivotConfig?.enabled);
}

export function getTableRowHeight(rt: TableRuntime): number {
  const d = rt.options.density === 'compact' ? 30 : rt.options.density === 'spacious' ? 44 : 36;
  return Math.max(24, rt.options.rowHeight ?? d);
}

export function getTableOverscan(rt: TableRuntime): number {
  return Math.max(2, rt.options.overscan ?? 8);
}

export function getTableShowRowDragHandle(rt: TableRuntime): boolean {
  return Boolean(rt.options.rowDragReorder && !rt.remoteModel && !isTablePivotActive(rt));
}

export function getTableDragColWidth(rt: TableRuntime): number {
  return getTableShowRowDragHandle(rt) ? 28 : 0;
}

export function getTableSelectColWidth(rt: TableRuntime): number {
  return rt.options.selectable ? 36 : 0;
}

export function getTableTotalMatchingRows(rt: TableRuntime): number {
  return rt.remoteModel ? rt.remoteModel.getTotalRows() : rt.processedRows.length;
}

export function formatTableCount(rt: TableRuntime, count: number): string {
  return count.toLocaleString(rt.options.locale);
}

export function canMoveTableRows(rt: TableRuntime): boolean {
  return !rt.remoteModel && !rt.sorts.length && !rt.groupBy?.length && !rt.options.treeData;
}

export function getOrderedTableLocalRows(rt: TableRuntime): TableRow[] {
  return orderLocalRowsByKeys(rt.options.rows, rt.rowOrder, rt.options);
}

export function getTableDisplayRowKey(rt: TableRuntime, row: TableRow, fallbackIndex: number): string {
  if (isTablePivotActive(rt) && typeof row[PIVOT_KEY_FIELD] === 'string') {
    return row[PIVOT_KEY_FIELD] as string;
  }
  return getTableRowKey(rt.options, row, fallbackIndex);
}

export function getTableColumnWidth(rt: TableRuntime, col: TableColumn): number {
  return clampColumnWidth(
    col,
    rt.columnWidths.get(col.key) ?? rt.computedFlexWidths.get(col.key) ?? col.width ?? 140
  );
}

export function recomputeTableFlexWidths(rt: TableRuntime): void {
  const clientW = rt.dom.scrollerEl.clientWidth;
  if (!clientW || isTablePivotActive(rt)) {
    rt.computedFlexWidths.clear();
    return;
  }
  const visible = getTableVisibleColumns(rt);
  const available = Math.max(0, clientW - getTableDragColWidth(rt) - getTableSelectColWidth(rt));
  rt.computedFlexWidths = computeFlexColumnWidths(visible, rt.columnWidths, available);
}

export function getTableVisibleColumns(rt: TableRuntime): TableColumn[] {
  if (isTablePivotActive(rt) && rt.pivotResult) {
    return rt.options.dir === 'rtl'
      ? [
          ...rt.pivotResult.columns.filter((c) => c.pinned === 'right').reverse(),
          ...rt.pivotResult.columns.filter((c) => !c.pinned),
          ...rt.pivotResult.columns.filter((c) => c.pinned === 'left').reverse(),
        ]
      : rt.pivotResult.columns;
  }
  const groupConfigs = buildColumnGroupConfigMap(rt.options.columnGroups);
  const byKey = new Map(rt.columns.map((c) => [c.key, c]));
  const orderedCandidates: TableColumn[] = [];
  for (const key of rt.columnOrder) {
    const col = byKey.get(key);
    if (col) orderedCandidates.push(col);
  }
  const ordered = resolveVisibleColumnsForGroupState(
    orderedCandidates,
    rt.hiddenColumns,
    rt.collapsedColumnGroups,
    groupConfigs
  );
  const left = ordered.filter((c) => rt.pinnedColumns.get(c.key) === 'left');
  const center = ordered.filter((c) => !rt.pinnedColumns.has(c.key));
  const right = ordered.filter((c) => rt.pinnedColumns.get(c.key) === 'right');
  return rt.options.dir === 'rtl' ? [...right.reverse(), ...center, ...left.reverse()] : [...left, ...center, ...right];
}

export function getTableLayoutPins(rt: TableRuntime): ReadonlyMap<string, 'left' | 'right'> {
  if (isTablePivotActive(rt) && rt.pivotResult) {
    const pins = new Map<string, 'left' | 'right'>();
    for (const col of rt.pivotResult.columns) {
      if (col.pinned === 'left' || col.pinned === 'right') {
        pins.set(col.key, rt.options.dir === 'rtl' ? (col.pinned === 'left' ? 'right' : 'left') : col.pinned);
      }
    }
    return pins;
  }
  if (rt.options.dir !== 'rtl') return rt.pinnedColumns;
  return new Map([...rt.pinnedColumns].map(([key, pin]) => [key, pin === 'left' ? 'right' : 'left']));
}

export function getTableTotalWidth(rt: TableRuntime): number {
  return (
    getTableDragColWidth(rt) +
    getTableSelectColWidth(rt) +
    getTableVisibleColumns(rt).reduce((sum, col) => sum + getTableColumnWidth(rt, col), 0)
  );
}

export function getTableRemoteLoadedEntries(
  rt: TableRuntime
): Array<{ row: TableRow; index: number }> {
  if (!rt.remoteModel) return [];
  if (rt.remoteModel.isGrouped()) {
    if (rt.displayRows.length === 0) {
      return rt.remoteModel.getLoadedRowEntries(rt.expandedRemoteGroups);
    }
    const entries: Array<{ row: TableRow; index: number }> = [];
    forEachMaterializedDisplayRow(rt.displayRows, (entry) => {
      if (entry.kind === 'data') {
        entries.push({ row: entry.row, index: entry.dataIndex });
      }
    });
    return entries;
  }
  return rt.remoteModel.getLoadedRowEntries();
}

interface CachedRowKeyIndex {
  rowKeyOpt: TableOptions['rowKey'];
  length: number;
  byKey: Map<string, { row: TableRow; index: number }>;
}

const localRowKeyIndexCache = new WeakMap<TableRow[], CachedRowKeyIndex>();

function getLocalRowKeyIndex(rt: TableRuntime): Map<string, { row: TableRow; index: number }> {
  const rows = rt.options.rows;
  const cached = localRowKeyIndexCache.get(rows);
  if (cached && cached.rowKeyOpt === rt.options.rowKey && cached.length === rows.length) {
    return cached.byKey;
  }
  const byKey = new Map<string, { row: TableRow; index: number }>();
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const key = getTableRowKey(rt.options, row, i);
    if (!byKey.has(key)) {
      byKey.set(key, { row, index: i });
    }
  }
  localRowKeyIndexCache.set(rows, {
    rowKeyOpt: rt.options.rowKey,
    length: rows.length,
    byKey,
  });
  return byKey;
}

/** Builds an O(1)-lookup function for batch operations across selected ranges or draft cells. */
export function createTableRowLookup(
  rt: TableRuntime,
  preferDisplay = false
): (rowKey: string) => { row: TableRow; index: number } | null {
  if (preferDisplay && isTablePivotActive(rt) && rt.pivotResult) {
    const byKey = new Map<string, { row: TableRow; index: number }>();
    const rows = rt.pivotResult.rows;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      const key = getTableDisplayRowKey(rt, row, i);
      if (!byKey.has(key)) byKey.set(key, { row, index: i });
    }
    return (rowKey: string) => byKey.get(rowKey) ?? null;
  }
  if (rt.remoteModel) {
    const byKey = new Map<string, { row: TableRow; index: number }>();
    for (const entry of getTableRemoteLoadedEntries(rt)) {
      const key = getTableRowKey(rt.options, entry.row, entry.index);
      if (!byKey.has(key)) byKey.set(key, entry);
    }
    return (rowKey: string) => byKey.get(rowKey) ?? null;
  }
  const localMap = getLocalRowKeyIndex(rt);
  return (rowKey: string) => {
    const hit = localMap.get(rowKey);
    if (hit && getTableRowKey(rt.options, hit.row, hit.index) === rowKey) {
      return hit;
    }
    return findTableDataRowByKey(rt, rowKey);
  };
}

export function findTableDataRowByKey(rt: TableRuntime, rowKey: string): { row: TableRow; index: number } | null {
  if (!rt.remoteModel) {
    const localMap = getLocalRowKeyIndex(rt);
    const hit = localMap.get(rowKey);
    if (hit && getTableRowKey(rt.options, hit.row, hit.index) === rowKey) {
      return hit;
    }
    for (let i = 0; i < rt.options.rows.length; i++) {
      const row = rt.options.rows[i]!;
      if (getTableRowKey(rt.options, row, i) === rowKey) {
        localMap.set(rowKey, { row, index: i });
        return { row, index: i };
      }
    }
    return null;
  }
  for (const entry of getTableRemoteLoadedEntries(rt)) {
    if (getTableRowKey(rt.options, entry.row, entry.index) === rowKey) return entry;
  }
  return null;
}

export function findTableDisplayDataRowByKey(rt: TableRuntime, rowKey: string): { row: TableRow; index: number } | null {
  if (isTablePivotActive(rt) && rt.pivotResult) {
    for (let i = 0; i < rt.pivotResult.rows.length; i++) {
      const row = rt.pivotResult.rows[i]!;
      if (getTableDisplayRowKey(rt, row, i) === rowKey) return { row, index: i };
    }
    return null;
  }
  return findTableDataRowByKey(rt, rowKey);
}

export function destroyActiveCellEditor(rt: TableRuntime): void {
  const session = rt.activeEditorSession;
  if (!session) return;
  rt.activeEditorSession = null;
  try {
    session.instance.element.remove();
  } catch {
    /* ignore detach errors */
  }
  if (session.instance.destroy) {
    try {
      session.instance.destroy();
    } catch {
      /* ignore cleanup errors during teardown */
    }
  }
}

export function runTableCellCleanups(rt: TableRuntime): void {
  for (const fn of rt.activeCellCleanups) {
    try { fn(); } catch { /* ignore cleanup errors during teardown */ }
  }
  rt.activeCellCleanups = [];
}

export function applyTableThemeAndDensity(rt: TableRuntime): void {
  for (const prop of rt.appliedThemeProps) rt.dom.rootEl.style.removeProperty(prop);
  rt.appliedThemeProps = [];
  const density = rt.options.density ?? 'comfortable';
  rt.dom.rootEl.dataset.density = density;
  rt.dom.rootEl.style.fontSize = density === 'compact' ? '12px' : density === 'spacious' ? '14px' : '13px';
  if (rt.options.dir) rt.dom.rootEl.setAttribute('dir', rt.options.dir);
  else rt.dom.rootEl.removeAttribute('dir');
  const t = rt.options.theme;
  if (!t) return;
  const setProp = (prop: string, value: string | undefined): void => {
    if (!value) return;
    rt.dom.rootEl.style.setProperty(prop, value);
    rt.appliedThemeProps.push(prop);
  };
  setProp('--pd-font-family', t.fontFamily);
  setProp('--pd-bg', t.bg);
  setProp('--pd-surface', t.surface);
  setProp('--pd-surface-subtle', t.surfaceSubtle);
  setProp('--pd-surface-raised', t.surfaceRaised);
  setProp('--pd-surface-overlay', t.surfaceOverlay);
  setProp('--pd-border', t.border);
  setProp('--pd-text', t.text);
  setProp('--pd-text-muted', t.textMuted);
  setProp('--pd-accent', t.accent);
  setProp('--pd-accent-hover', t.accentHover);
  setProp('--pd-accent-text', t.accentText);
  setProp('--pd-radius', t.radius);
  setProp('--pd-shadow', t.shadow);
}
