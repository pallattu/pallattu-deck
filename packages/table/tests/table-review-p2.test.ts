import { describe, expect, it } from 'vitest';
import { buildFillDownResult, buildFillRightResult, resolveSelectedCellRange } from '../src/cell-range.js';
import { buildTablePrintHtml, toCsv } from '../src/csv.js';
import { applyChangesToRows, EditHistoryStack } from '../src/edit-engine.js';
import { resolveTableMessages } from '../src/messages.js';
import { computeTablePivot, PIVOT_KEY_FIELD } from '../src/pivot-engine.js';
import { makeTableCellKey } from '../src/row-model.js';
import { commitDraftChanges, stageDraftCellChange } from '../src/table-drafts.js';
import { applyTableTransaction, deleteTableRows, startTableCellEdit, startTableRowEdit } from '../src/table-editing-coordinator.js';
import { computePaginatedTableFindMatches, formatTableFindAnnouncement } from '../src/table-find.js';
import { handleTableKeyDown, handleTablePaste, type TableKeyboardContext } from '../src/table-keyboard.js';
import type { TableRow, TableState } from '../src/types.js';
import {
  createMemoryTableSyncHub,
  createTableStateSync,
  extractScopedTableState,
  type TableStateSyncEnvelope,
  type TableStateSyncTarget,
} from '../src/state-sync.js';
import type { TableCoordinatorHooks, TableRuntime } from '../src/table-runtime.js';
import { getTableTotalWidth } from '../src/table-runtime.js';
import {
  clearTableSelectedCells,
  copyTableSelectionToTsv,
  enforceTableSelectionRules,
  fillTableDown,
  fillTableRight,
  getTableEffectiveSelectedRowKeys,
  getTableSelectedCellRange,
  getTableSelectedCount,
  getTableSelectedRangeData,
  getTableSelectedRows,
  getTableSelectionDescriptor,
  getTableSelectionSummary,
  goToTableFindMatch,
  isTableRowSelected,
  pasteTableTsv,
  reconcileTableCellSelection,
  recomputeTableFindMatches,
  smartFillTableSelection,
} from '../src/table-selection-find-coordinator.js';
import {
  applyTableStatePatch,
  fitTableColumnsToViewport,
  reconcileTablePaginationOptions,
  resolveTableColumnsState,
  setTableColumnFilter,
  setTableGroupBy,
} from '../src/table-state-columns-coordinator.js';
import {
  buildTableStateSnapshot,
  mergeColumnOrderKeys,
  pruneRemovedColumnsFromState,
  syncColumnPinDefinitions,
} from '../src/table-state-helpers.js';
import {
  buildTableDisplayRowsForPage,
  ensureTableColumnVisible,
  focusTableDisplayIndex,
  recomputeTableRows,
  syncTableFocusedIndexFromKey,
  syncTableGridDimensions,
} from '../src/table-view-coordinator.js';

describe('Table review P2 regressions', () => {
  it('TB38: focusTableDisplayIndex resolves display row keys for pivot/data rows and valid visible columns', () => {
    const columns = [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name' },
      { key: 'amount', label: 'Amount' },
    ];
    const row0 = { [PIVOT_KEY_FIELD]: 'pv-emea', id: 'EMEA', name: 'EMEA Total', amount: 400 };
    const row1 = { id: 'r-2', name: 'Row 2', amount: 200 };

    const rt = {
      options: {
        rows: [row0, row1],
        rowKey: 'id',
        columns,
      },
      columns,
      columnOrder: ['id', 'name', 'amount'],
      hiddenColumns: new Set(['id']),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map(),
      displayRows: [
        { kind: 'data', row: row0, dataIndex: 0 },
        { kind: 'data', row: row1, dataIndex: 1 },
      ],
      focusedDisplayIndex: -1,
      focusedRowKey: null,
      activeCell: { rowKey: 'stale', columnKey: 'id' },
      rangeAnchor: null,
      cellRanges: [],
      pivotConfig: { enabled: true, rows: ['region'], columns: [], values: [{ key: 'amount', agg: 'sum' }] },
      pivotResult: {
        columns: [
          { key: 'name', label: 'Name' },
          { key: 'amount', label: 'Amount' },
        ],
        rows: [row0],
        grandTotals: {},
        rowCount: 1,
        pivotColumnCount: 0,
      },
    } as unknown as TableRuntime;

    let rendered = 0;
    let ensuredRow = -1;
    let summaryUpdates = 0;
    const hooks = {
      updateSelectionSummary: () => {
        summaryUpdates += 1;
      },
      ensureRowVisible: (idx: number) => {
        ensuredRow = idx;
      },
      renderVisibleRows: () => {
        rendered += 1;
      },
    } as unknown as TableCoordinatorHooks;

    focusTableDisplayIndex(rt, hooks, 0, false);

    expect(rt.focusedDisplayIndex).toBe(0);
    expect(rt.focusedRowKey).toBe('pv-emea');
    // Stale/hidden column 'id' falls back to first visible column 'name'
    expect(rt.activeCell).toEqual({ rowKey: 'pv-emea', columnKey: 'name' });
    expect(rt.cellRanges).toEqual([{ start: rt.activeCell!, end: rt.activeCell! }]);
    expect(ensuredRow).toBe(0);
    expect(summaryUpdates).toBe(1);
    expect(rendered).toBe(1);

    // Non-pivot mode: hidden column 'id' falls back to visible 'name', preserves valid 'amount'
    rt.pivotConfig = null;
    rt.activeCell = { rowKey: 'r-2', columnKey: 'id' };
    focusTableDisplayIndex(rt, hooks, 1, false);
    expect(rt.focusedRowKey).toBe('r-2');
    expect(rt.activeCell).toEqual({ rowKey: 'r-2', columnKey: 'name' });

    rt.activeCell = { rowKey: 'pv-emea', columnKey: 'amount' };
    focusTableDisplayIndex(rt, hooks, 1, false);
    expect(rt.focusedRowKey).toBe('r-2');
    expect(rt.activeCell).toEqual({ rowKey: 'r-2', columnKey: 'amount' });
  });

  it('TB39: handleTableKeyDown and handleTablePaste ignore non-grid interactive controls and resolve display keys', () => {
    const columns = [{ key: 'name', label: 'Name', editable: true }];
    const row = { [PIVOT_KEY_FIELD]: 'pv-row', id: 'r-1', name: 'Alpha' };
    let focusedCount = 0;
    let clearCount = 0;
    let editCount = 0;
    let pasteCount = 0;
    let toggledKey: string | null = null;

    const ctx: TableKeyboardContext = {
      displayRows: [{ kind: 'data', row, dataIndex: 0 }],
      editingCell: null,
      editingRowKey: null,
      activeCell: { rowKey: 'pv-row', columnKey: 'name' },
      rangeAnchor: { rowKey: 'pv-row', columnKey: 'name' },
      focusedDisplayIndex: 0,
      options: { rows: [row], rowKey: 'id', columns, selectable: true, editable: true },
      isRtl: false,
      getDisplayRowKey: (r) => String(r[PIVOT_KEY_FIELD] ?? r.id),
      getVisibleColumns: () => columns,
      copySelectionToTsv: () => '',
      pasteTsv: async () => {
        pasteCount += 1;
        return { applied: 0, rejected: [] };
      },
      clearSelectedCells: async () => {
        clearCount += 1;
        return true;
      },
      undoEdit: async () => false,
      redoEdit: async () => false,
      fillDown: async () => false,
      fillRight: async () => false,
      startCellEdit: () => {
        editCount += 1;
        return true;
      },
      ensureColumnVisible: () => {},
      setCellRange: () => {},
      focusDisplayIndex: () => {
        focusedCount += 1;
      },
      toggleGroup: () => {},
      isRowSelected: () => false,
      toggleRowSelectionByKey: (k) => {
        toggledKey = k;
      },
    };

    const makeKeyEvent = (key: string, target: EventTarget | null) =>
      ({
        key,
        target,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        preventDefault: () => {},
      }) as unknown as KeyboardEvent;

    for (const tagName of ['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'A']) {
      handleTableKeyDown(makeKeyEvent('ArrowDown', { tagName } as unknown as EventTarget), ctx);
      handleTableKeyDown(makeKeyEvent('Delete', { tagName } as unknown as EventTarget), ctx);
      handleTableKeyDown(makeKeyEvent('a', { tagName } as unknown as EventTarget), ctx);
      handleTablePaste(
        {
          target: { tagName } as unknown as EventTarget,
          clipboardData: { getData: () => 'Beta' },
          preventDefault: () => {},
        } as unknown as ClipboardEvent,
        ctx
      );
    }
    handleTableKeyDown(
      makeKeyEvent('ArrowDown', { tagName: 'DIV', isContentEditable: true } as unknown as EventTarget),
      ctx
    );

    expect(focusedCount).toBe(0);
    expect(clearCount).toBe(0);
    expect(editCount).toBe(0);
    expect(pasteCount).toBe(0);

    // Non-ignored grid element uses getDisplayRowKey on Space selection
    handleTableKeyDown(makeKeyEvent(' ', { tagName: 'DIV' } as unknown as EventTarget), ctx);
    expect(toggledKey).toBe('pv-row');
  });

  it('TB40: programmatic cell and row editing validate visibility, reveal targets, and roll back unmounted edits', () => {
    const columns = [
      { key: 'id', label: 'ID', editable: false },
      { key: 'secret', label: 'Secret', editable: true },
      { key: 'name', label: 'Name', editable: true },
    ];
    const r1 = { id: 'r-1', secret: 's1', name: 'Row 1' };
    const rFiltered = { id: 'r-filtered', secret: 's2', name: 'Hidden Row' };
    const r2 = { id: 'r-2', secret: 's3', name: 'Row 2' };

    const revealed: Array<{ row?: number; col?: string }> = [];
    let synced = 0;
    let rendered = 0;

    const rt = {
      options: { rows: [r1, rFiltered, r2], rowKey: 'id', columns, editable: true },
      columns,
      columnOrder: ['id', 'secret', 'name'],
      hiddenColumns: new Set(['secret']),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map(),
      displayRows: [
        { kind: 'data', row: r1, dataIndex: 0 },
        { kind: 'data', row: r2, dataIndex: 2 },
      ],
      focusedDisplayIndex: -1,
      focusedRowKey: null,
      activeCell: null,
      rangeAnchor: null,
      cellRanges: [],
      editingCell: null,
      editingInitialChar: undefined,
      activeEditorSession: null,
      rowEditSession: null,
      pivotConfig: null,
      pivotResult: null,
      remoteModel: null,
    } as unknown as TableRuntime;

    const hooks = {
      ensureRowVisible: (idx: number) => revealed.push({ row: idx }),
      ensureColumnVisible: (key: string) => revealed.push({ col: key }),
      renderVisibleRows: () => {
        rendered += 1;
      },
      syncPanels: () => {
        synced += 1;
      },
      renderHeader: () => {},
      startRowEdit: (rk: string, ck?: string) => startTableRowEdit(rt, hooks, rk, ck),
    } as unknown as TableCoordinatorHooks;

    // Hidden column rejected
    expect(startTableCellEdit(rt, hooks, 'r-1', 'secret')).toBe(false);
    expect(rt.editingCell).toBeNull();

    // Filtered-out row rejected
    expect(startTableCellEdit(rt, hooks, 'r-filtered', 'name')).toBe(false);
    expect(rt.editingCell).toBeNull();

    // Valid off-screen visible row & column reveals target and starts edit
    expect(startTableCellEdit(rt, hooks, 'r-2', 'name')).toBe(true);
    expect(revealed).toEqual([{ row: 1 }, { col: 'name' }]);
    expect(rt.focusedDisplayIndex).toBe(1);
    expect(rt.focusedRowKey).toBe('r-2');
    expect(rt.editingCell).toEqual({ rowKey: 'r-2', columnKey: 'name' });
    expect(rendered).toBe(1);

    // Row edit mode checks visibility as well
    revealed.length = 0;
    expect(startTableRowEdit(rt, hooks, 'r-filtered')).toBe(false);
    expect(startTableRowEdit(rt, hooks, 'r-2', 'secret')).toBe(false);
    expect(startTableRowEdit(rt, hooks, 'r-1')).toBe(true);
    expect(revealed).toEqual([{ row: 0 }, { col: 'name' }]);
    expect(rt.rowEditSession?.rowKey).toBe('r-1');
    expect(synced).toBe(1);
  });

  it('TB41: ensureTableColumnVisible accounts for drag/select width and layout pins, and goToTableFindMatch reveals both axes', () => {
    const columns = [
      { key: 'pinL', label: 'Pinned', width: 100, pinned: 'left' as const },
      { key: 'c1', label: 'C1', width: 150 },
      { key: 'c2', label: 'C2', width: 150 },
      { key: 'c3', label: 'C3', width: 150 },
    ];
    const scrollerEl = { scrollLeft: 0, clientWidth: 320 } as unknown as HTMLElement;
    const rt = {
      options: {
        rows: [{ id: 'r1' }],
        rowKey: 'id',
        columns,
        selectable: true,
        rowDragReorder: true,
      },
      columns,
      columnOrder: ['pinL', 'c1', 'c2', 'c3'],
      hiddenColumns: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map([['pinL', 'left' as const]]),
      columnWidths: new Map<string, number>(),
      computedFlexWidths: new Map<string, number>(),
      rowMoveActive: true,
      pivotConfig: null,
      pivotResult: null,
      remoteModel: null,
      dom: { scrollerEl },
      findMatches: [{ rowKey: 'r40', columnKey: 'c3', displayIndex: 39 }],
      findIndex: -1,
      focusedDisplayIndex: -1,
      focusedRowKey: null,
      activeCell: null,
      rangeAnchor: null,
      cellRanges: [],
    } as unknown as TableRuntime;

    // Select col (36) + drag col (28) + pinL (100) = 164 fixed leading width -> available = 320 - 164 = 156
    // c3 occupies [300, 450] in center offsets -> needs scrollLeft = 450 - 156 = 294
    ensureTableColumnVisible(rt, 'c3', columns);
    expect(scrollerEl.scrollLeft).toBe(294);

    let revealedRow = -1;
    let revealedCol = '';
    let headerRendered = 0;
    let bodyRendered = 0;
    let statusUpdated = 0;
    scrollerEl.scrollLeft = 0;
    const hooks = {
      ensureRowVisible: (idx: number) => {
        revealedRow = idx;
      },
      ensureColumnVisible: (key: string, cols: typeof columns) => {
        revealedCol = key;
        ensureTableColumnVisible(rt, key, cols);
      },
      renderHeader: () => {
        headerRendered += 1;
      },
      renderVisibleRows: () => {
        bodyRendered += 1;
      },
      updateFindStatus: () => {
        statusUpdated += 1;
      },
    } as unknown as TableCoordinatorHooks;

    goToTableFindMatch(rt, hooks, 0);
    expect(revealedRow).toBe(39);
    expect(revealedCol).toBe('c3');
    expect(scrollerEl.scrollLeft).toBe(294);
    expect(headerRendered).toBe(1);
    expect(bodyRendered).toBe(1);
    expect(statusUpdated).toBe(1);
  });

  it('TB42: recomputeTableFindMatches clamps index, announces status changes, and avoids "0 of N"', () => {
    const messages = resolveTableMessages('en-US');
    expect(formatTableFindAnnouncement('gamma', 3, -1, messages, String)).toBe('1 of 3');

    const columns = [{ key: 'name', label: 'Name' }];
    const rAlpha = { id: '1', name: 'Alpha item' };
    const rGamma1 = { id: '2', name: 'Gamma one' };
    const rGamma2 = { id: '3', name: 'Gamma two' };
    const rGamma3 = { id: '4', name: 'Gamma three' };

    const findStatusEl = { textContent: '' } as unknown as HTMLElement;
    const rt = {
      options: { rows: [rAlpha, rGamma1, rGamma2, rGamma3], rowKey: 'id', columns },
      columns,
      columnOrder: ['name'],
      hiddenColumns: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map(),
      displayRows: [
        { kind: 'data', row: rGamma1, dataIndex: 1 },
        { kind: 'data', row: rGamma2, dataIndex: 2 },
        { kind: 'data', row: rGamma3, dataIndex: 3 },
      ],
      findQuery: 'gamma',
      findMatches: [
        { rowKey: '2', columnKey: 'name', displayIndex: 0 },
        { rowKey: '3', columnKey: 'name', displayIndex: 1 },
        { rowKey: '4', columnKey: 'name', displayIndex: 2 },
      ],
      findIndex: 2,
      findDirty: true,
      findStatusEl,
      pivotConfig: null,
      pivotResult: null,
      remoteModel: null,
    } as unknown as TableRuntime;

    let announcements = 0;
    const hooks = {
      updateFindStatus: () => {
        announcements += 1;
        findStatusEl.textContent = formatTableFindAnnouncement(
          rt.findQuery,
          rt.findMatches.length,
          rt.findIndex,
          messages,
          String
        );
      },
    } as unknown as TableCoordinatorHooks;

    // Remove the previously active 3rd match -> index clamps to 1 ('2 of 2'), never -1 ('0 of 2')
    rt.displayRows = [
      { kind: 'data', row: rGamma1, dataIndex: 1 },
      { kind: 'data', row: rGamma2, dataIndex: 2 },
    ];
    recomputeTableFindMatches(rt, hooks, true);
    expect(rt.findIndex).toBe(1);
    expect(findStatusEl.textContent).toBe('2 of 2');
    expect(announcements).toBe(1);

    // Filter down to only Alpha -> 0 matches and 'No matches'
    rt.displayRows = [{ kind: 'data', row: rAlpha, dataIndex: 0 }];
    rt.findDirty = true;
    recomputeTableFindMatches(rt, hooks, true);
    expect(rt.findIndex).toBe(-1);
    expect(findStatusEl.textContent).toBe(messages.findNoMatches);

    // Reintroduce Gamma -> activeIndex resets cleanly to 0 ('1 of 1')
    rt.displayRows = [{ kind: 'data', row: rGamma1, dataIndex: 1 }];
    rt.findDirty = true;
    recomputeTableFindMatches(rt, hooks, true);
    expect(rt.findIndex).toBe(0);
    expect(findStatusEl.textContent).toBe('1 of 1');
  });

  it('TB43: paginated local Find scans all filtered pages and jumps pages, while remote sources stay loaded-only', () => {
    const columns = [{ key: 'name', label: 'Name' }];
    const rows = [
      { id: '1', name: 'Alpha item' },
      { id: '2', name: 'Beta item' },
      { id: '3', name: 'Gamma item' },
    ];

    const directMatches = computePaginatedTableFindMatches(
      'gamma',
      3,
      (p) => [{ kind: 'data', row: rows[p]!, dataIndex: p }],
      columns,
      { rows, rowKey: 'id', columns }
    );
    expect(directMatches).toEqual([{ rowKey: '3', columnKey: 'name', displayIndex: 0, page: 2 }]);

    const scrollerEl = { scrollLeft: 0, clientWidth: 400 } as unknown as HTMLElement;
    const rt = {
      options: { rows, rowKey: 'id', columns, pagination: { pageSize: 1 } },
      columns,
      columnOrder: ['name'],
      hiddenColumns: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map(),
      processedRows: rows,
      displayRows: [{ kind: 'data', row: rows[0]!, dataIndex: 0 }],
      currentPage: 0,
      pageSize: 1,
      groupBy: undefined,
      collapsedGroups: new Set<string>(),
      expandedGroups: new Set<string>(),
      expandedDetailKeys: new Set<string>(),
      messages: resolveTableMessages('en-US'),
      findQuery: 'gamma',
      findMatches: [],
      findIndex: -1,
      findDirty: true,
      pivotConfig: null,
      pivotResult: null,
      remoteModel: null,
      dom: { scrollerEl },
    } as unknown as TableRuntime;

    let paginationRenders = 0;
    let countUpdates = 0;
    let statusUpdates = 0;
    let bodyRenders = 0;
    const hooks = {
      getPaginationInfo: () => ({ enabled: true, page: rt.currentPage, pageSize: 1, totalRows: 3, totalPages: 3 }),
      getDisplayRowsForPage: (p: number, size: number, map?: Map<Record<string, unknown>, number>) =>
        buildTableDisplayRowsForPage(rt, p, size, map),
      rebuildDisplayRows: () => {
        rt.displayRows = buildTableDisplayRowsForPage(rt, rt.currentPage, 1);
        rt.findDirty = true;
      },
      renderPagination: () => {
        paginationRenders += 1;
      },
      updateCountText: () => {
        countUpdates += 1;
      },
      ensureRowVisible: () => {},
      ensureColumnVisible: () => {},
      renderHeader: () => {},
      updateFindStatus: () => {
        statusUpdates += 1;
      },
      renderVisibleRows: () => {
        bodyRenders += 1;
      },
    } as unknown as TableCoordinatorHooks;

    recomputeTableFindMatches(rt, hooks, true);
    expect(rt.findMatches).toEqual([{ rowKey: '3', columnKey: 'name', displayIndex: 0, page: 2 }]);
    expect(rt.findIndex).toBe(0);

    goToTableFindMatch(rt, hooks, 0);
    expect(rt.currentPage).toBe(2);
    expect(rt.focusedRowKey).toBe('3');
    expect(rt.activeCell).toEqual({ rowKey: '3', columnKey: 'name' });
    expect(paginationRenders).toBe(1);
    expect(countUpdates).toBe(1);
    expect(statusUpdates).toBe(2);
    expect(bodyRenders).toBe(1);

    // Remote boundary: when remoteModel is active, Find only scans current loaded displayRows
    rt.remoteModel = {} as TableRuntime['remoteModel'];
    rt.currentPage = 0;
    rt.displayRows = [{ kind: 'data', row: rows[0]!, dataIndex: 0 }];
    rt.findQuery = 'gamma';
    recomputeTableFindMatches(rt, hooks, false);
    expect(rt.findMatches).toEqual([]);
  });

  it('TB44: pivot mode cell selection, summary, copy, range data, and Find use pivot keys and stay read-only', async () => {
    const baseCols = [
      { key: 'id', label: 'ID' },
      { key: 'region', label: 'Region' },
      { key: 'val', label: 'Value', type: 'number' as const, editable: true },
    ];
    const pivotCols = [
      { key: 'region', label: 'Region', pinned: 'left' as const },
      { key: 'val__avg', label: 'Avg(Value)', type: 'number' as const },
    ];
    const pivotRow1 = { [PIVOT_KEY_FIELD]: 'pivot:s:EMEA', region: 'EMEA', val__avg: 15 };
    const pivotRow2 = { [PIVOT_KEY_FIELD]: 'pivot:s:NA', region: 'NA', val__avg: 25 };

    const rt = {
      options: {
        rows: [{ id: 'r1', region: 'EMEA', val: 15 }],
        rowKey: 'id',
        columns: baseCols,
        editable: true,
      },
      columns: baseCols,
      columnOrder: ['id', 'region', 'val'],
      hiddenColumns: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map(),
      processedRows: [{ id: 'r1', region: 'EMEA', val: 15 }],
      displayRows: [
        { kind: 'data', row: pivotRow1, dataIndex: 0 },
        { kind: 'data', row: pivotRow2, dataIndex: 1 },
      ],
      cellRanges: [
        {
          start: { rowKey: 'pivot:s:EMEA', columnKey: 'val__avg' },
          end: { rowKey: 'pivot:s:NA', columnKey: 'val__avg' },
        },
      ],
      activeCell: { rowKey: 'pivot:s:EMEA', columnKey: 'val__avg' },
      rangeAnchor: { rowKey: 'pivot:s:EMEA', columnKey: 'val__avg' },
      draftChanges: new Map(),
      findQuery: '15',
      findMatches: [],
      findIndex: -1,
      findDirty: true,
      pivotConfig: { enabled: true, rowFields: ['region'], columnFields: [], values: [{ field: 'val', aggFunc: 'avg' }] },
      pivotResult: {
        columns: pivotCols,
        rows: [pivotRow1, pivotRow2],
        grandTotals: { val__avg: 20 },
        dataRowCount: 2,
      },
      remoteModel: null,
    } as unknown as TableRuntime;

    const hooks = {
      getSelectedCellRange: () => getTableSelectedCellRange(rt),
      getPaginationInfo: () => ({ enabled: false, page: 0, pageSize: 25, totalRows: 1, totalPages: 1 }),
      updateSelectionSummary: () => {},
      updateFindStatus: () => {},
    } as unknown as TableCoordinatorHooks;

    // Selection reconciliation keeps valid pivot key coordinates
    reconcileTableCellSelection(rt, hooks);
    expect(rt.cellRanges).toHaveLength(1);
    expect(rt.activeCell).toEqual({ rowKey: 'pivot:s:EMEA', columnKey: 'val__avg' });

    expect(getTableSelectedCellRange(rt)).toEqual([
      { rowKey: 'pivot:s:EMEA', columnKey: 'val__avg' },
      { rowKey: 'pivot:s:NA', columnKey: 'val__avg' },
    ]);

    const summary = getTableSelectionSummary(rt, hooks);
    expect(summary.cellCount).toBe(2);
    expect(summary.numericCount).toBe(2);
    expect(summary.sum).toBe(40);
    expect(summary.avg).toBe(20);

    expect(copyTableSelectionToTsv(rt, hooks)).toBe('15\n25');
    expect(getTableSelectedRangeData(rt, hooks).rows).toEqual([
      { region: 'EMEA', val__avg: 15 },
      { region: 'NA', val__avg: 25 },
    ]);

    recomputeTableFindMatches(rt, hooks, false);
    expect(rt.findMatches).toEqual([{ rowKey: 'pivot:s:EMEA', columnKey: 'val__avg', displayIndex: 0 }]);

    // Write operations remain strictly blocked in pivot mode
    expect(startTableCellEdit(rt, hooks, 'pivot:s:EMEA', 'val__avg')).toBe(false);
    expect(await clearTableSelectedCells(rt, hooks)).toBe(false);
    expect(await pasteTableTsv(rt, hooks, '99')).toEqual({ applied: 0, rejected: [] });
    expect(await fillTableDown(rt, hooks)).toBe(false);
    expect(await fillTableRight(rt, hooks)).toBe(false);
  });

  it('TB45: pivot dimensions receive source row context and format once across grid, CSV, and print HTML', () => {
    const messages = resolveTableMessages('en-US');
    const sourceRows = [
      { id: '1', prefix: 'PRE', region: 'EMEA', amount: 10 },
      { id: '2', prefix: 'PRE', region: 'EMEA', amount: 20 },
    ];
    const sourceColumns = [
      { key: 'id', label: 'ID' },
      {
        key: 'region',
        label: 'Region',
        format: (val: unknown, row: Record<string, unknown>) => `${String(row.prefix ?? 'MISSING')}-${String(val)}`,
      },
      { key: 'amount', label: 'Amount', type: 'number' as const },
    ];

    const pivot = computeTablePivot(
      sourceRows,
      sourceColumns,
      { enabled: true, rowFields: ['region'], columnFields: [], values: [{ field: 'amount', aggFunc: 'sum' }] },
      [],
      messages
    );

    expect(pivot.rows).toHaveLength(1);
    expect(pivot.rows[0]!.region).toBe('PRE-EMEA');
    const dimCol = pivot.columns.find((c) => c.key === 'region')!;
    expect(dimCol.format).toBeUndefined();

    const csv = toCsv(pivot.rows, pivot.columns, { escapeFormulas: false });
    expect(csv).toContain('PRE-EMEA');
    expect(csv).not.toContain('PRE-PRE-EMEA');
    expect(csv).not.toContain('MISSING');

    const printHtml = buildTablePrintHtml(pivot.rows, pivot.columns, 'Pivot Report');
    expect(printHtml).toContain('PRE-EMEA');
    expect(printHtml).not.toContain('PRE-PRE-EMEA');
    expect(printHtml).not.toContain('MISSING');
  });

  it('TB46: resolveTableColumnsState(rt, true) prunes removed base columns and syncTableGridDimensions refreshes counts and widths', () => {
    const attrs = new Map<string, string>();
    const scrollerEl = {
      clientWidth: 300,
      scrollLeft: 420,
      setAttribute: (k: string, v: string) => attrs.set(k, v),
    } as unknown as HTMLElement;
    const makeStyleEl = () => ({ style: { minWidth: '' } }) as unknown as HTMLElement;

    const initialCols = [
      { key: 'a', label: 'A', width: 120 },
      { key: 'b', label: 'B', width: 120 },
      { key: 'c', label: 'C', width: 120 },
    ];
    const rt = {
      options: { rows: [{ id: '1', a: 1, b: 2, c: 3 }], columns: [{ key: 'a', label: 'A', width: 120 }], selectable: true },
      baseColumns: initialCols,
      columns: initialCols,
      calculatedColumns: [],
      calculatedColumnErrors: new Map<string, string>(),
      columnOrder: ['a', 'b', 'c'],
      hiddenColumns: new Set(['c']),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map([['b', 'left' as const]]),
      columnWidths: new Map([['b', 200]]),
      computedFlexWidths: new Map<string, number>(),
      sorts: [{ key: 'b', direction: 'asc' as const }],
      columnFilterValues: new Map([['b', '2']]),
      filterExpression: null,
      activeCell: { rowKey: '1', columnKey: 'b' },
      rangeAnchor: { rowKey: '1', columnKey: 'b' },
      cellRanges: [{ start: { rowKey: '1', columnKey: 'b' }, end: { rowKey: '1', columnKey: 'b' } }],
      displayRows: [{ kind: 'data', row: { id: '1', a: 1 }, dataIndex: 0 }],
      pivotConfig: null,
      pivotResult: null,
      remoteModel: null,
      dom: {
        scrollerEl,
        headerWrapEl: makeStyleEl(),
        groupHeaderEl: makeStyleEl(),
        headerEl: makeStyleEl(),
        filterRowEl: makeStyleEl(),
        spacerEl: makeStyleEl(),
      },
    } as unknown as TableRuntime;

    resolveTableColumnsState(rt, true);
    expect(rt.columns.map((c) => c.key)).toEqual(['a']);
    expect(rt.sorts).toEqual([]);
    expect(rt.columnFilterValues.has('b')).toBe(false);
    expect(rt.columnWidths.has('b')).toBe(false);
    expect(rt.hiddenColumns.has('c')).toBe(false);
    expect(rt.pinnedColumns.has('b')).toBe(false);
    expect(rt.activeCell).toBeNull();

    syncTableGridDimensions(rt);
    // 1 visible data column + 1 selection checkbox column = 2
    expect(attrs.get('aria-colcount')).toBe('2');
    expect(attrs.get('aria-rowcount')).toBe('2');
    expect(rt.dom.spacerEl.style.minWidth).toBe('300px');
    expect(scrollerEl.scrollLeft).toBe(0);
  });

  it('TB47: fitTableColumnsToViewport reserves drag handle, select column, and active layout pins', () => {
    const columns = [
      { key: 'pinL', label: 'Pin', width: 100, pinned: 'left' as const },
      { key: 'a', label: 'A', width: 300, minWidth: 80 },
      { key: 'b', label: 'B', width: 300, minWidth: 80 },
      { key: 'c', label: 'C', width: 300, minWidth: 80 },
    ];
    const rt = {
      options: { rows: [{ id: '1' }], columns, selectable: true, rowDragReorder: true },
      columns,
      columnOrder: ['pinL', 'a', 'b', 'c'],
      hiddenColumns: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map([['pinL', 'left' as const]]),
      columnWidths: new Map<string, number>(),
      computedFlexWidths: new Map<string, number>(),
      pivotConfig: null,
      pivotResult: null,
      remoteModel: null,
      dom: {
        scrollerEl: { clientWidth: 848 } as HTMLElement,
        spacerEl: { style: { minWidth: '' } } as unknown as HTMLElement,
      },
    } as unknown as TableRuntime;

    const hooks = {
      rebuildRowLayout: () => {},
      renderHeader: () => {},
      renderVisibleRows: () => {},
      renderTotalsRow: () => {},
      emitStateChange: () => {},
    } as unknown as TableCoordinatorHooks;

    fitTableColumnsToViewport(rt, hooks);
    // 28 (drag) + 36 (select) + 100 (pinL) + flex columns = exact 848 with zero overflow
    expect(getTableTotalWidth(rt)).toBe(848);
  });

  it('TB48: Fill Down, Smart Fill, and undo resolve derived valueGetter/valueSetter columns', async () => {
    const budgetCol = {
      key: 'budgetView',
      label: 'Budget',
      editable: true,
      editor: 'number' as const,
      valueGetter: (r: Record<string, unknown>) => (r.meta as { budget: number }).budget,
      valueSetter: (r: Record<string, unknown>, v: unknown) => ({
        ...r,
        meta: { ...(r.meta as { budget: number }), budget: Number(v) },
      }),
    };
    const otherCol = {
      key: 'seedCopy',
      label: 'Target',
      editable: true,
      editor: 'number' as const,
      valueGetter: (r: Record<string, unknown>) => (r.meta as { target: number }).target,
      valueSetter: (r: Record<string, unknown>, v: unknown) => ({
        ...r,
        meta: { ...(r.meta as { target: number }), target: Number(v) },
      }),
    };
    const columns = [budgetCol, otherCol];
    const rows = [
      { id: '1', meta: { budget: 100, target: 0 } },
      { id: '2', meta: { budget: 200, target: 0 } },
      { id: '3', meta: { budget: 300, target: 0 } },
    ];
    const opts = { rows, rowKey: 'id', columns, editable: true };
    const findByKey = (rk: string) => {
      const idx = opts.rows.findIndex((r) => r.id === rk);
      return idx >= 0 ? { row: opts.rows[idx]!, index: idx } : null;
    };

    const downCoords = [
      { rowKey: '1', columnKey: 'budgetView' },
      { rowKey: '2', columnKey: 'budgetView' },
      { rowKey: '3', columnKey: 'budgetView' },
    ];
    const downRes = buildFillDownResult(downCoords, columns, opts, findByKey);
    expect(downRes.rejected).toEqual([]);
    expect(downRes.changes.map((c) => [c.rowKey, c.previousValue, c.nextValue])).toEqual([
      ['2', 200, 100],
      ['3', 300, 100],
    ]);

    const colByKey = new Map(columns.map((c) => [c.key, c]));
    const updatedRows = applyChangesToRows(rows, opts, downRes.changes, false, colByKey);
    expect((updatedRows[1]!.meta as { budget: number }).budget).toBe(100);
    expect((updatedRows[2]!.meta as { budget: number }).budget).toBe(100);
    expect((updatedRows[1] as Record<string, unknown>).budgetView).toBeUndefined();

    // Fill Right reads budgetView getter too
    const rightRes = buildFillRightResult(
      [
        { rowKey: '1', columnKey: 'budgetView' },
        { rowKey: '1', columnKey: 'seedCopy' },
      ],
      columns,
      opts,
      findByKey
    );
    expect(rightRes.changes).toHaveLength(1);
    expect(rightRes.changes[0]!.nextValue).toBe(100);

    // Smart Fill Down uses resolved valueGetter (distinguishes non-empty seed rows 1 & 2 from empty row 3)
    const sparseRows = [
      { id: '1', meta: { budget: 10, target: 0 } },
      { id: '2', meta: { budget: 20, target: 0 } },
      { id: '3', meta: { budget: null as unknown as number, target: 0 } },
    ];
    let committedChanges: Array<{ rowKey: string; nextValue: unknown }> = [];
    const rt = {
      options: { rows: sparseRows, rowKey: 'id', columns, editable: true },
      columns,
      columnOrder: ['budgetView', 'seedCopy'],
      hiddenColumns: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map(),
      displayRows: sparseRows.map((row, dataIndex) => ({ kind: 'data' as const, row, dataIndex })),
      cellRanges: [{ start: { rowKey: '1', columnKey: 'budgetView' }, end: { rowKey: '3', columnKey: 'budgetView' } }],
      activeCell: { rowKey: '1', columnKey: 'budgetView' },
      draftChanges: new Map(),
      pivotConfig: null,
      pivotResult: null,
      remoteModel: null,
    } as unknown as TableRuntime;
    const hooks = {
      setCellRange: () => {},
      commitCellChanges: async (chs: Array<{ rowKey: string; nextValue: unknown }>) => {
        committedChanges = chs;
        return true;
      },
    } as unknown as TableCoordinatorHooks;

    const smartOk = await smartFillTableSelection(rt, hooks, 'down');
    expect(smartOk).toBe(true);
    expect(committedChanges).toEqual([{ rowKey: '3', columnKey: 'budgetView', previousValue: null, nextValue: 30, row: sparseRows[2] }]);
  });

  it('TB49: makeTableCellKey keeps colliding rowKey/columnKey combinations distinct across range and drafts', () => {
    expect(makeTableCellKey('a::b', 'c')).not.toBe(makeTableCellKey('a', 'b::c'));
    expect(makeTableCellKey('a:b', 'c')).not.toBe(makeTableCellKey('a', 'b:c'));

    const columns = [
      { key: 'c', label: 'C', editable: true },
      { key: 'b::c', label: 'B::C', editable: true },
    ];
    const row1 = { id: 'a::b', c: 'V1', 'b::c': 'V2' };
    const row2 = { id: 'a', c: 'V3', 'b::c': 'V4' };
    const opts = { rows: [row1, row2], rowKey: 'id', columns, editable: true, editMode: 'batch' as const };
    const displayRows = [
      { kind: 'data' as const, row: row1, dataIndex: 0 },
      { kind: 'data' as const, row: row2, dataIndex: 1 },
    ];

    const selected = resolveSelectedCellRange(
      [
        { start: { rowKey: 'a::b', columnKey: 'c' }, end: { rowKey: 'a::b', columnKey: 'c' } },
        { start: { rowKey: 'a', columnKey: 'b::c' }, end: { rowKey: 'a', columnKey: 'b::c' } },
      ],
      null,
      null,
      columns,
      displayRows,
      opts
    );
    expect(selected).toEqual([
      { rowKey: 'a::b', columnKey: 'c' },
      { rowKey: 'a', columnKey: 'b::c' },
    ]);

    const drafts = new Map();
    expect(stageDraftCellChange(drafts, { row: row1, index: 0 }, columns[0], 'a::b', 'Edited-1')).toBe(true);
    expect(stageDraftCellChange(drafts, { row: row2, index: 1 }, columns[1], 'a', 'Edited-2')).toBe(true);
    expect(drafts.size).toBe(2);
    // Reverting first draft leaves the second draft intact
    expect(stageDraftCellChange(drafts, { row: row1, index: 0 }, columns[0], 'a::b', 'V1')).toBe(true);
    expect(drafts.size).toBe(1);
    expect(drafts.get(makeTableCellKey('a', 'b::c'))?.draftValue).toBe('Edited-2');
  });

  it('TB50: commitDraftChanges handles constructor, toString, hasOwnProperty, and __proto__ row IDs safely', async () => {
    const columns = [
      { key: 'id', label: 'ID' },
      { key: 'val', label: 'Val', editable: true },
    ];
    const specialIds = ['constructor', 'toString', 'hasOwnProperty', '__proto__'];
    let rejectPhase = true;
    let opts = {
      rows: specialIds.map((id, i) => ({ id, val: i + 1 })),
      rowKey: 'id',
      columns,
      editable: true,
      editMode: 'batch' as const,
      onSaveDrafts: async () =>
        rejectPhase ? { rejectedRows: { constructor: 'Conflict' } } : { rejectedRows: {} },
    };

    const draftChanges = new Map();
    const editHistory = new EditHistoryStack();
    const messages = resolveTableMessages('en-US');

    specialIds.forEach((id, i) => {
      stageDraftCellChange(draftChanges, { row: opts.rows[i]!, index: i }, columns[1], id, (i + 1) * 10);
    });

    const params = {
      get allDrafts() {
        return Array.from(draftChanges.values()).map((d) => ({ ...d }));
      },
      draftChanges,
      editHistory,
      messages,
      getOptions: () => opts,
      setOptions: (next: typeof opts) => {
        opts = next;
      },
      getColumns: () => columns,
      getDataEpoch: () => 1,
      isDestroyed: () => false,
      isSaving: () => false,
      setSaving: () => {},
      setStatusText: () => {},
      findDataRowByKey: (rk: string) => {
        const idx = opts.rows.findIndex((r) => r.id === rk);
        return idx >= 0 ? { row: opts.rows[idx]!, index: idx } : null;
      },
      recomputeRows: () => {},
      renderDraftBar: () => {},
      renderVisibleRows: () => {},
      getDraftChangesSnapshot: () => Array.from(draftChanges.values()),
    };

    // First save rejects only 'constructor', accepting 'toString', 'hasOwnProperty', '__proto__'
    const res1 = await commitDraftChanges(params);
    expect(res1.savedRowKeys).toEqual(['toString', 'hasOwnProperty', '__proto__']);
    expect(Object.keys(res1.rejectedRows)).toEqual(['constructor']);
    expect(res1.rejectedRows.constructor).toBe('Conflict');
    expect(draftChanges.size).toBe(1);
    expect(draftChanges.get(makeTableCellKey('constructor', 'val'))?.saveError).toBe('Conflict');

    // Retry succeeds with empty rejectedRows
    rejectPhase = false;
    const res2 = await commitDraftChanges(params);
    expect(res2.savedRowKeys).toEqual(['constructor']);
    expect(res2.rejectedRows).toEqual({});
    expect(draftChanges.size).toBe(0);
    expect(opts.rows.find((r) => r.id === 'constructor')?.val).toBe(10);
  });

  it('TB51: local transactions and row replacements prune stale selection and focus while preserving remote keys', () => {
    const columns = [{ key: 'id', label: 'ID' }, { key: 'name', label: 'Name' }];
    const rowA = { id: 'A', name: 'Alpha' };
    const rowB = { id: 'B', name: 'Beta' };
    let selectionEmitCount = 0;

    const rt = {
      options: { rows: [rowA, rowB], rowKey: 'id', columns, selectable: true },
      columns,
      columnOrder: ['id', 'name'],
      hiddenColumns: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map(),
      processedRows: [rowA, rowB],
      displayRows: [
        { kind: 'data', row: rowA, dataIndex: 0 },
        { kind: 'data', row: rowB, dataIndex: 1 },
      ],
      selectionMode: 'explicit',
      selectedRowKeys: new Set(['B']),
      excludedRowKeys: new Set<string>(),
      lastSelectedRowKey: 'B',
      focusedRowKey: 'B',
      focusedDisplayIndex: 1,
      draftChanges: new Map(),
      draftRevisions: new Map(),
      cellCommitTracks: new Map(),
      editHistory: new EditHistoryStack(),
      fillDragCleanup: null,
      activeEditorSession: null,
      editingCell: null,
      rowEditSession: null,
      pivotConfig: null,
      pivotResult: null,
      remoteModel: null,
    } as unknown as TableRuntime;

    const hooks = {
      resolveColumns: () => {},
      syncColumnOrderWithColumns: () => {},
      recomputeRows: () => {
        rt.processedRows = [...rt.options.rows];
        rt.displayRows = rt.processedRows.map((row, dataIndex) => ({ kind: 'data' as const, row, dataIndex }));
        syncTableFocusedIndexFromKey(rt);
      },
      renderDraftBar: () => {},
      renderHeader: () => {},
      renderVisibleRows: () => {},
      syncPanels: () => {},
      emitSelectionChange: () => {
        selectionEmitCount += 1;
      },
    } as unknown as TableCoordinatorHooks;

    applyTableTransaction(rt, hooks, { remove: ['B'] });
    expect(getTableSelectedCount(rt)).toBe(0);
    expect(getTableSelectedRows(rt)).toEqual([]);
    expect(rt.lastSelectedRowKey).toBeNull();
    expect(rt.focusedRowKey).toBeNull();
    expect(selectionEmitCount).toBe(1);

    // Filtered-out local row retains focus key because it still exists in options.rows
    rt.focusedRowKey = 'A';
    rt.displayRows = [];
    syncTableFocusedIndexFromKey(rt);
    expect(rt.focusedRowKey).toBe('A');

    // Remote model preserves legitimate unloaded selections & focus keys
    rt.remoteModel = {} as TableRuntime['remoteModel'];
    rt.selectedRowKeys = new Set(['REMOTE-UNLOADED']);
    rt.focusedRowKey = 'REMOTE-UNLOADED';
    rt.focusedDisplayIndex = -1;
    expect(enforceTableSelectionRules(rt)).toBe(false);
    syncTableFocusedIndexFromKey(rt);
    expect(rt.selectedRowKeys.has('REMOTE-UNLOADED')).toBe(true);
    expect(rt.focusedRowKey).toBe('REMOTE-UNLOADED');
  });

  it('TB52: checks local query membership, exclusions, and eligibility in isTableRowSelected during allMatching', () => {
    const rt = {
      options: {
        rowKey: 'id',
        selectable: true,
        isRowSelectable: (row: TableRow) => !row.locked,
        rows: [
          { id: 'A1', team: 'Alpha', locked: false },
          { id: 'A2', team: 'Alpha', locked: false },
          { id: 'A3', team: 'Alpha', locked: true },
          { id: 'B1', team: 'Beta', locked: false },
        ],
        columns: [],
      },
      processedRows: [
        { id: 'A1', team: 'Alpha', locked: false },
        { id: 'A2', team: 'Alpha', locked: false },
        { id: 'A3', team: 'Alpha', locked: true },
      ],
      remoteModel: null,
      selectionMode: 'allMatching' as const,
      selectedRowKeys: new Set<string>(),
      excludedRowKeys: new Set<string>(['A2']),
      lastSelectedRowKey: null,
    } as unknown as TableRuntime;

    expect(isTableRowSelected(rt, 'A1')).toBe(true);
    expect(isTableRowSelected(rt, 'A2')).toBe(false); // excluded
    expect(isTableRowSelected(rt, 'A3')).toBe(false); // ineligible
    expect(isTableRowSelected(rt, 'B1')).toBe(false); // nonmatching filtered-out row
    expect(isTableRowSelected(rt, 'MISSING')).toBe(false); // missing row key

    const selected = getTableSelectedRows(rt, false).map((r) => String(r.id));
    expect(selected).toEqual(['A1']);

    // Remote allMatching still reports unloaded keys selected unless excluded
    const remoteRt = {
      ...rt,
      remoteModel: {
        isGrouped: () => false,
        getLoadedRowEntries: () => [{ row: { id: 'R1', team: 'Alpha', locked: false }, index: 0 }],
      },
    } as unknown as TableRuntime;
    expect(isTableRowSelected(remoteRt, 'UNLOADED-99')).toBe(true);
    expect(isTableRowSelected(remoteRt, 'A2')).toBe(false);
  });

  it('TB53: resolves local allMatching selection, exclusions, eligibility, and cancellation in deleteTableRows', async () => {
    const baseRows: TableRow[] = [
      { id: 'A1', team: 'Alpha', locked: false },
      { id: 'A2', team: 'Alpha', locked: false },
      { id: 'A3', team: 'Alpha', locked: true },
      { id: 'B1', team: 'Beta', locked: false },
    ];
    let allowDelete = false;
    const requestedDeletes: Array<{ ids: string[]; keys: string[] }> = [];
    let selectionChanges = 0;

    const rt = {
      destroyed: false,
      dataEpoch: 0,
      messages: resolveTableMessages(),
      options: {
        rowKey: 'id',
        selectable: true,
        isRowSelectable: (row: TableRow) => !row.locked,
        rows: [...baseRows],
        columns: [{ key: 'team', label: 'Team' }],
        onRowDelete: async (rows: TableRow[], keys: string[]) => {
          requestedDeletes.push({ ids: rows.map((r) => String(r.id)), keys: [...keys] });
          return allowDelete;
        },
      },
      columns: [{ key: 'team', label: 'Team' }],
      processedRows: baseRows.filter((r) => r.team === 'Alpha'),
      remoteModel: null,
      pivotConfig: null,
      pivotResult: null,
      selectionMode: 'allMatching' as const,
      selectedRowKeys: new Set<string>(),
      excludedRowKeys: new Set<string>(['A2']),
      lastSelectedRowKey: null,
      pinnedRowKeys: new Set<string>(['A1', 'B1']),
      focusedRowKey: 'A1' as string | null,
      focusedDisplayIndex: 0,
      editingCell: null,
      rowEditSession: null,
      draftChanges: new Map(),
      draftRevisions: new Map(),
      cellCommitTracks: new Map(),
      editHistory: new EditHistoryStack(),
      lastDraftStatusText: null,
      lastFailedBatch: null,
      lastFailedBatchEpoch: null,
      lastEditError: null,
      dom: {
        rowActionStatus: { textContent: '' },
      },
    } as unknown as TableRuntime;

    const hooks = {
      getVisibleColumns: () => rt.columns,
      resolveColumns: () => {},
      syncColumnOrderWithColumns: () => {},
      recomputeRows: () => {
        rt.processedRows = rt.options.rows.filter((r) => r.team === 'Alpha');
      },
      renderHeader: () => {},
      renderVisibleRows: () => {},
      renderTotalsRow: () => {},
      renderDraftBar: () => {},
      renderEditBanner: () => {},
      updateCountText: () => {},
      syncPanels: () => {},
      emitSelectionChange: () => { selectionChanges += 1; },
      emitStateChange: () => {},
      getSelectedRowKeys: () => [...rt.selectedRowKeys],
      setRows: (next: TableRow[]) => { rt.options.rows = next; },
      setFocusedRowKey: () => {},
      setCellRange: () => {},
      startRowEdit: () => false,
    } as unknown as TableCoordinatorHooks;

    expect(getTableEffectiveSelectedRowKeys(rt)).toEqual(['A1']);

    // Cancelled delete keeps allMatching selection intact
    expect(await deleteTableRows(rt, hooks)).toBe(0);
    expect(requestedDeletes).toEqual([{ ids: ['A1'], keys: ['A1'] }]);
    expect(rt.options.rows.map((r) => r.id)).toEqual(['A1', 'A2', 'A3', 'B1']);
    expect(rt.selectionMode).toBe('allMatching');
    expect(rt.excludedRowKeys.has('A2')).toBe(true);

    // Approved delete removes only matched eligible non-excluded A1 and resets selection
    allowDelete = true;
    expect(await deleteTableRows(rt, hooks)).toBe(1);
    expect(rt.options.rows.map((r) => r.id)).toEqual(['A2', 'A3', 'B1']);
    expect(rt.selectionMode).toBe('explicit');
    expect(rt.selectedRowKeys.size).toBe(0);
    expect(rt.excludedRowKeys.size).toBe(0);
    expect(rt.pinnedRowKeys.has('A1')).toBe(false);
    expect(rt.pinnedRowKeys.has('B1')).toBe(true);
    expect(selectionChanges).toBe(1);

    // Unfiltered selectAllMatching deletes all eligible remaining rows
    rt.processedRows = rt.options.rows;
    rt.selectionMode = 'allMatching';
    expect(await deleteTableRows(rt, hooks)).toBe(2);
    expect(rt.options.rows.map((r) => r.id)).toEqual(['A3']);
    expect(rt.selectionMode).toBe('explicit');

    // Remote allMatching delete remains host-owned (returns 0 without deleting or prompting)
    const beforeRemoteRequests = requestedDeletes.length;
    rt.options.isRowSelectable = undefined;
    rt.selectionMode = 'allMatching';
    rt.remoteModel = {
      isGrouped: () => false,
      getLoadedRowEntries: () => [],
    } as unknown as TableRuntime['remoteModel'];
    expect(getTableEffectiveSelectedRowKeys(rt)).toEqual([]);
    expect(await deleteTableRows(rt, hooks)).toBe(0);
    expect(requestedDeletes.length).toBe(beforeRemoteRequests);
    expect(rt.selectionMode).toBe('allMatching');
  });

  it('TB54: returns detached state snapshots and isolates caller-mutated filters and groupBy arrays', () => {
    const inputFilter = { type: 'set' as const, values: ['Alpha'] };
    const inputGroupBy = ['team'];

    const rt = {
      options: {
        rowKey: 'id',
        selectable: true,
        rows: [{ id: '1', team: 'Alpha' }],
        columns: [
          { key: 'id', label: 'ID' },
          { key: 'team', label: 'Team' },
        ],
      },
      columns: [
        { key: 'id', label: 'ID' },
        { key: 'team', label: 'Team' },
      ],
      columnFilterValues: new Map(),
      calculatedColumns: [],
      conditionalFormats: [],
      columnOrder: ['id', 'team'],
      columnWidths: new Map(),
      hiddenColumns: new Set<string>(),
      pinnedColumns: new Map(),
      pinnedRowKeys: new Set<string>(),
      rowOrder: [],
      selectedRowKeys: new Set<string>(),
      selectionMode: 'explicit' as const,
      excludedRowKeys: new Set<string>(),
      focusedRowKey: null,
      collapsedGroups: new Set<string>(),
      expandedGroups: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      sorts: [],
      searchQuery: '',
      filterExpression: null,
      groupBy: [...inputGroupBy],
      pivotConfig: null,
      pivotResult: null,
      processedRows: [{ id: '1', team: 'Alpha' }],
      remoteModel: null,
      dom: { scrollerEl: { scrollTop: 0 } },
    } as unknown as TableRuntime;

    const hooks = {
      resolveColumns: () => {},
      syncColumnOrderWithColumns: () => {},
      recomputeRows: () => {},
      renderHeader: () => {},
      renderVisibleRows: () => {},
      syncPanels: () => {},
      emitSelectionChange: () => {},
      emitFilterChange: () => {},
      emitStateChange: () => {},
    } as unknown as TableCoordinatorHooks;

    // Input isolation via setTableColumnFilter and setTableGroupBy
    setTableColumnFilter(rt, hooks, 'team', inputFilter);
    inputFilter.values.push('Beta');
    const mutableGroupInput = ['team'];
    setTableGroupBy(rt, hooks, mutableGroupInput);
    mutableGroupInput.push('id');

    const snapshot = buildTableStateSnapshot(rt);
    expect(snapshot.columnFilters.team).toEqual({ type: 'set', values: ['Alpha'] });
    expect(snapshot.groupBy).toEqual(['team']);

    // Mutating returned snapshot does not corrupt live runtime state
    const teamFilter = snapshot.columnFilters.team;
    if (typeof teamFilter === 'object' && teamFilter.type === 'set') {
      teamFilter.values.push('Injected');
    }
    if (Array.isArray(snapshot.groupBy)) {
      snapshot.groupBy.push('InjectedCol');
    }

    const secondSnapshot = buildTableStateSnapshot(rt);
    expect(secondSnapshot.columnFilters.team).toEqual({ type: 'set', values: ['Alpha'] });
    expect(secondSnapshot.groupBy).toEqual(['team']);

    // Mutating descriptor does not corrupt live runtime state
    const desc = getTableSelectionDescriptor(rt, hooks, false);
    const descFilter = desc.query.columnFilters.team;
    if (typeof descFilter === 'object' && descFilter.type === 'set') {
      descFilter.values.push('FromDesc');
    }
    expect(buildTableStateSnapshot(rt).columnFilters.team).toEqual({ type: 'set', values: ['Alpha'] });

    // Input isolation via applyTableStatePatch
    const patchFilter = { type: 'set' as const, values: ['Gamma'] };
    const patchGroups = ['id'];
    applyTableStatePatch(
      rt,
      hooks,
      { columnFilters: { team: patchFilter }, groupBy: patchGroups },
      false
    );
    patchFilter.values.push('MutatedAfterPatch');
    patchGroups.push('team');

    const afterPatch = buildTableStateSnapshot(rt);
    expect(afterPatch.columnFilters.team).toEqual({ type: 'set', values: ['Gamma'] });
    expect(afterPatch.groupBy).toEqual(['id']);
  });

  it('TB55: deduplicates columnOrder entries and appends missing columns once', () => {
    const cols = [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name' },
      { key: 'v', label: 'Value' },
      { key: 'extra', label: 'Extra' },
    ];
    const normalized = mergeColumnOrderKeys(cols, ['v', 'v', 'name', 'unknown', 'id', 'name']);
    expect(normalized).toEqual(['v', 'name', 'id', 'extra']);

    const orderedCols = normalized.map((key) => cols.find((c) => c.key === key)!);
    const csv = toCsv([{ id: '1', name: 'Alpha', v: 42, extra: 'ok' }], orderedCols);
    expect(csv.split(/\r?\n/)[0]).toBe('Value,Name,ID,Extra');
  });

  it('TB56: enforces lockVisible, lockPinned, lockPosition, and at least one visible column on state restore', () => {
    const columns = [
      { key: 'id', label: 'ID', lockVisible: true, lockPinned: true, lockPosition: 'left' as const, pinned: 'left' as const },
      { key: 'name', label: 'Name' },
      { key: 'role', label: 'Role', lockPosition: true },
      { key: 'status', label: 'Status', lockPinned: true, lockPosition: 'right' as const },
    ];
    const rt = {
      options: { rowKey: 'id', selectable: false, rows: [], columns },
      columns,
      columnFilterValues: new Map(),
      calculatedColumns: [],
      conditionalFormats: [],
      columnOrder: ['id', 'name', 'role', 'status'],
      columnWidths: new Map(),
      hiddenColumns: new Set<string>(),
      pinnedColumns: new Map<string, 'left' | 'right'>([['id', 'left']]),
      pinnedRowKeys: new Set<string>(),
      rowOrder: [],
      selectedRowKeys: new Set<string>(),
      selectionMode: 'explicit' as const,
      excludedRowKeys: new Set<string>(),
      focusedRowKey: null,
      collapsedGroups: new Set<string>(),
      expandedGroups: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      sorts: [],
      searchQuery: '',
      filterExpression: null,
      groupBy: undefined,
      pivotConfig: null,
      pivotResult: null,
      processedRows: [],
      remoteModel: null,
    } as unknown as TableRuntime;

    const hooks = {
      resolveColumns: () => {},
      syncColumnOrderWithColumns: () => {},
      emitSelectionChange: () => {},
      emitStateChange: () => {},
    } as unknown as TableCoordinatorHooks;

    applyTableStatePatch(
      rt,
      hooks,
      {
        hiddenColumns: ['id', 'name', 'role', 'status'],
        pinnedColumns: { id: 'right', name: 'right', status: 'left' },
        columnOrder: ['status', 'role', 'name', 'id'],
      },
      false
    );

    // lockVisible keeps id visible; name/role/status can hide (id remains visible)
    expect(rt.hiddenColumns.has('id')).toBe(false);
    expect([...rt.hiddenColumns].sort()).toEqual(['name', 'role', 'status']);
    // lockPinned preserves id='left' and keeps unpinned status unpinned while allowing unlocked name='right'
    expect(rt.pinnedColumns.get('id')).toBe('left');
    expect(rt.pinnedColumns.has('status')).toBe(false);
    expect(rt.pinnedColumns.get('name')).toBe('right');
    // lockPosition preserves id first, role fixed at index 2, status last
    expect(rt.columnOrder).toEqual(['id', 'name', 'role', 'status']);

    // Even when no columns have lockVisible, hiding all columns keeps one column visible
    columns[0]!.lockVisible = false;
    rt.hiddenColumns = new Set(['role', 'status']);
    applyTableStatePatch(
      rt,
      hooks,
      { hiddenColumns: ['id', 'name', 'role', 'status'] },
      false
    );
    expect(rt.hiddenColumns.size).toBe(3);
    expect(rt.hiddenColumns.has('id')).toBe(false);
  });

  it('TB57: prunes removed base columns from sort, filter, filterExpression, groupBy, and pivot state', () => {
    const baseCols = [
      { key: 'id', label: 'ID' },
      { key: 'team', label: 'Team' },
      { key: 'score', label: 'Score' },
    ];
    const rt = {
      options: {
        rowKey: 'id',
        columns: [
          { key: 'id', label: 'ID' },
          { key: 'score', label: 'Score' },
        ],
        rows: [],
      },
      baseColumns: baseCols,
      columns: baseCols,
      calculatedColumns: [],
      calculatedColumnErrors: new Map(),
      messages: resolveTableMessages(),
      sorts: [
        { key: 'team', dir: 'asc' as const },
        { key: 'score', dir: 'desc' as const },
      ],
      columnFilterValues: new Map([
        ['team', 'Alpha'],
        ['score', '10'],
      ]),
      columnWidths: new Map([['team', 140], ['score', 120]]),
      hiddenColumns: new Set(['team']),
      pinnedColumns: new Map<string, 'left' | 'right'>([['team', 'left'], ['score', 'right']]),
      filterExpression: {
        join: 'and' as const,
        conditions: [
          { field: 'team', operator: 'equals' as const, value: 'Alpha' },
          { field: 'score', operator: 'gt' as const, value: 5 },
        ],
      },
      groupBy: ['team', 'score'],
      collapsedGroups: new Set(['group:Alpha']),
      expandedGroups: new Set(['group:Alpha']),
      activeCell: { rowKey: '1', columnKey: 'team' },
      rangeAnchor: { rowKey: '1', columnKey: 'team' },
      cellRanges: [{ start: { rowKey: '1', columnKey: 'team' }, end: { rowKey: '1', columnKey: 'score' } }],
      pivotConfig: {
        enabled: true,
        rowFields: ['team', 'score'],
        columnFields: ['team'],
        values: [
          { field: 'team', aggFunc: 'count' as const },
          { field: 'score', aggFunc: 'sum' as const },
        ],
      },
    } as unknown as TableRuntime;

    resolveTableColumnsState(rt, true);

    expect(rt.sorts).toEqual([{ key: 'score', dir: 'desc' }]);
    expect([...rt.columnFilterValues.entries()]).toEqual([['score', '10']]);
    expect(rt.columnWidths.has('team')).toBe(false);
    expect(rt.hiddenColumns.has('team')).toBe(false);
    expect(rt.pinnedColumns.has('team')).toBe(false);
    expect(rt.filterExpression).toEqual({
      join: 'and',
      conditions: [{ field: 'score', operator: 'gt', value: 5 }],
    });
    expect(rt.groupBy).toEqual(['score']);
    expect(rt.collapsedGroups.size).toBe(0);
    expect(rt.expandedGroups.size).toBe(0);
    expect(rt.activeCell).toBeNull();
    expect(rt.cellRanges).toEqual([]);
    expect(rt.pivotConfig).toEqual({
      enabled: true,
      rowFields: ['score'],
      columnFields: [],
      values: [{ field: 'score', aggFunc: 'sum' }],
    });

    // String groupBy is also cleared cleanly when its base column is removed
    const prunedStringGroup = pruneRemovedColumnsFromState(new Set(['team']), {
      sorts: [],
      columnFilterValues: new Map(),
      columnWidths: new Map(),
      hiddenColumns: new Set(),
      pinnedColumns: new Map(),
      filterExpression: null,
      groupBy: 'team',
      activeCell: null,
      rangeAnchor: null,
      cellRanges: [],
      pivotConfig: null,
    });
    expect(prunedStringGroup.groupBy).toBeUndefined();
  });

  it('TB58: syncColumnPinDefinitions applies explicit pins, unpins on null, and preserves omitted pins', () => {
    const pinnedColumns = new Map<string, 'left' | 'right'>([['name', 'left']]);
    syncColumnPinDefinitions(
      [
        { key: 'id', label: 'ID', pinned: 'left' },
        { key: 'name', label: 'Name' },
        { key: 'amount', label: 'Amount', pinned: 'right' },
      ],
      pinnedColumns
    );
    expect(Object.fromEntries(pinnedColumns)).toEqual({
      id: 'left',
      name: 'left',
      amount: 'right',
    });

    syncColumnPinDefinitions(
      [
        { key: 'id', label: 'ID', pinned: false },
        { key: 'name', label: 'Name' },
        { key: 'amount', label: 'Amount', pinned: null },
      ],
      pinnedColumns
    );
    expect(Object.fromEntries(pinnedColumns)).toEqual({
      name: 'left',
    });
  });

  it('TB59: reconciles pagination options on update and clamps stored currentPage when results shrink', () => {
    const rt = {
      options: {
        rowKey: 'id',
        pagination: { pageSize: 1, currentPage: 0 },
        rows: [
          { id: '1', team: 'Alpha' },
          { id: '2', team: 'Alpha' },
          { id: '3', team: 'Beta' },
        ],
        columns: [
          { key: 'id', label: 'ID' },
          { key: 'team', label: 'Team' },
        ],
      },
      columns: [
        { key: 'id', label: 'ID' },
        { key: 'team', label: 'Team' },
      ],
      columnOrder: ['id', 'team'],
      hiddenColumns: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map(),
      columnWidths: new Map(),
      computedFlexWidths: new Map(),
      pageSize: 1,
      currentPage: 2,
      rowOrder: [],
      sorts: [],
      searchQuery: '',
      columnFilterValues: new Map(),
      filterExpression: null,
      conditionalFormats: [],
      pivotConfig: null,
      pivotResult: null,
      remoteModel: null,
      processedRows: [],
      displayRows: [],
      filteredSourceRows: [],
      dom: {
        rootEl: { dir: 'ltr' },
        headerWrapEl: { style: {} },
        groupHeaderEl: { style: {} },
        headerEl: { style: {} },
        filterRowEl: { style: {} },
        spacerEl: { style: {} },
        scrollerEl: { setAttribute: () => {}, clientWidth: 600, scrollLeft: 0 },
      },
    } as unknown as TableRuntime;

    reconcileTablePaginationOptions(rt, rt.options.pagination, { pageSize: 2, currentPage: 0 });
    expect(rt.pageSize).toBe(2);
    expect(rt.currentPage).toBe(0);

    // Move to page 1 (second page of 2-per-page), filter to 1 Beta row -> clamps currentPage to 0
    rt.currentPage = 1;
    rt.columnFilterValues.set('team', 'Beta');
    const hooks = {
      rebuildDisplayRows: () => {},
      syncFocusedIndexFromKey: () => {},
      updateCountText: () => {},
      renderPagination: () => {},
      rebuildRowLayout: () => {},
    } as unknown as TableCoordinatorHooks;
    recomputeTableRows(rt, hooks);
    expect(rt.processedRows.length).toBe(1);
    expect(rt.currentPage).toBe(0);

    // Clearing the filter keeps stored currentPage at 0 instead of jumping back to stale page 1
    rt.columnFilterValues.clear();
    recomputeTableRows(rt, hooks);
    expect(rt.processedRows.length).toBe(3);
    expect(rt.currentPage).toBe(0);

    // Toggling pagination off resets stored currentPage to 0; toggling back on applies new size
    rt.currentPage = 1;
    reconcileTablePaginationOptions(rt, { pageSize: 2 }, false);
    expect(rt.currentPage).toBe(0);
    reconcileTablePaginationOptions(rt, false, { pageSize: 3 });
    expect(rt.pageSize).toBe(3);
    expect(rt.currentPage).toBe(0);
  });

  it('TB60: snapshots and state patches persist and restore expandedGroups for groupDefaultExpanded tables', () => {
    const columns = [
      { key: 'id', label: 'ID' },
      { key: 'region', label: 'Region' },
      { key: 'team', label: 'Team' },
    ];
    const rt = {
      options: {
        rowKey: 'id',
        selectable: false,
        groupDefaultExpanded: 0,
        rows: [
          { id: '1', region: 'North', team: 'Core' },
          { id: '2', region: 'North', team: 'Platform' },
        ],
        columns,
      },
      columns,
      columnFilterValues: new Map(),
      calculatedColumns: [],
      conditionalFormats: [],
      columnOrder: ['id', 'region', 'team'],
      columnWidths: new Map(),
      hiddenColumns: new Set<string>(),
      pinnedColumns: new Map(),
      pinnedRowKeys: new Set<string>(),
      rowOrder: [],
      selectedRowKeys: new Set<string>(),
      selectionMode: 'explicit' as const,
      excludedRowKeys: new Set<string>(),
      focusedRowKey: null,
      collapsedGroups: new Set<string>(),
      expandedGroups: new Set<string>(['region=North', 'region=North\0team=Core']),
      collapsedColumnGroups: new Set<string>(),
      sorts: [],
      searchQuery: '',
      filterExpression: null,
      groupBy: ['region', 'team'],
      pivotConfig: null,
      pivotResult: null,
      processedRows: [],
      remoteModel: null,
    } as unknown as TableRuntime;

    const hooks = {
      resolveColumns: () => {},
      syncColumnOrderWithColumns: () => {},
      emitSelectionChange: () => {},
      emitStateChange: () => {},
    } as unknown as TableCoordinatorHooks;

    const expandedSnap = buildTableStateSnapshot(rt);
    expect(expandedSnap.expandedGroups).toEqual(['region=North', 'region=North\0team=Core']);

    // Clearing all expansions while groupDefaultExpanded=0 still records empty expandedGroups array
    rt.expandedGroups.clear();
    const collapsedSnap = buildTableStateSnapshot(rt);
    expect(collapsedSnap.expandedGroups).toEqual([]);

    // Restoring the saved snapshot reinstates the explicit nested expansion overrides
    applyTableStatePatch(rt, hooks, expandedSnap, false);
    expect([...rt.expandedGroups]).toEqual(['region=North', 'region=North\0team=Core']);

    // Restoring collapsed snapshot clears the previous expansions
    applyTableStatePatch(rt, hooks, collapsedSnap, false);
    expect([...rt.expandedGroups]).toEqual([]);

    // When groupDefaultExpanded is unset and no expansions exist, expandedGroups is omitted
    rt.options.groupDefaultExpanded = -1;
    expect('expandedGroups' in buildTableStateSnapshot(rt)).toBe(false);
  });

  it('TB61: emits emitStateChange once when focusTableDisplayIndex or goToTableFindMatch changes focusedRowKey', () => {
    const columns = [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name' },
    ];
    const rows = [
      { id: 'R1', name: 'Alpha' },
      { id: 'R2', name: 'Alpha Two' },
    ];
    let stateChanges = 0;
    const rt = {
      options: { rowKey: 'id', rows, columns },
      columns,
      columnOrder: ['id', 'name'],
      hiddenColumns: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map(),
      displayRows: [
        { kind: 'data' as const, row: rows[0]!, dataIndex: 0 },
        { kind: 'data' as const, row: rows[1]!, dataIndex: 1 },
      ],
      focusedDisplayIndex: -1,
      focusedRowKey: null as string | null,
      activeCell: null,
      rangeAnchor: null,
      cellRanges: [],
      findQuery: 'alpha',
      findMatches: [
        { rowKey: 'R1', columnKey: 'id', displayIndex: 0 },
        { rowKey: 'R1', columnKey: 'name', displayIndex: 0 },
        { rowKey: 'R2', columnKey: 'name', displayIndex: 1 },
      ],
      findIndex: -1,
      currentPage: 0,
      dom: {
        rootEl: { dir: 'ltr' },
        scrollerEl: { scrollLeft: 0, clientWidth: 600 },
      },
    } as unknown as TableRuntime;

    const hooks = {
      updateSelectionSummary: () => {},
      ensureRowVisible: () => {},
      ensureColumnVisible: () => {},
      renderVisibleRows: () => {},
      updateFindStatus: () => {},
      renderHeader: () => {},
      emitStateChange: () => { stateChanges += 1; },
    } as unknown as TableCoordinatorHooks;

    // Moving focus onto R1 emits once; moving to same row R1 again emits zero times
    focusTableDisplayIndex(rt, hooks, 0);
    expect(rt.focusedRowKey).toBe('R1');
    expect(stateChanges).toBe(1);

    focusTableDisplayIndex(rt, hooks, 0);
    expect(stateChanges).toBe(1);

    // Find match on same row R1 does not re-emit; Find match on R2 emits once
    goToTableFindMatch(rt, hooks, 1);
    expect(rt.focusedRowKey).toBe('R1');
    expect(stateChanges).toBe(1);

    goToTableFindMatch(rt, hooks, 2);
    expect(rt.focusedRowKey).toBe('R2');
    expect(stateChanges).toBe(2);
  });

  it('TB62: enforces receiver sync scopes on incoming patches including broader and partial updates', () => {
    const createMockSyncTarget = (initial?: Partial<TableState>): TableStateSyncTarget & {
      receivedPatches: Partial<TableState>[];
    } => {
      let state: TableState = {
        version: 1,
        sorts: [],
        searchQuery: '',
        columnFilters: {},
        filterExpression: null,
        columnOrder: ['id', 'name'],
        columnWidths: {},
        hiddenColumns: [],
        pinnedColumns: {},
        pinnedRowKeys: [],
        rowOrder: [],
        selectedRowKeys: [],
        focusedRowKey: null,
        collapsedGroups: [],
        ...initial,
      };
      const receivedPatches: Partial<TableState>[] = [];
      const listeners = new Set<(s: TableState) => void>();
      return {
        getState: () => structuredClone(state),
        setState: (patch) => {
          receivedPatches.push(structuredClone(patch));
          state = { ...state, ...structuredClone(patch) };
          const snap = structuredClone(state);
          for (const l of listeners) l(snap);
        },
        subscribeState: (l) => {
          listeners.add(l);
          return () => listeners.delete(l);
        },
        receivedPatches,
      };
    };

    const hub = createMemoryTableSyncHub();
    const publisher = createMockSyncTarget();
    const searchOnly = createMockSyncTarget();
    const appliedEnvelopes: TableStateSyncEnvelope[] = [];

    const syncPub = createTableStateSync(publisher, {
      transport: hub,
      originId: 'pub',
      scopes: ['search', 'columns', 'selection'],
    });
    const syncSub = createTableStateSync(searchOnly, {
      transport: hub,
      originId: 'sub',
      scopes: ['search'],
      onSyncApplied: (env) => appliedEnvelopes.push(env),
    });

    // Pure out-of-scope column + selection update does not touch search-only subscriber
    publisher.setState({ hiddenColumns: ['id'], selectedRowKeys: ['R1'] });
    expect(searchOnly.getState().hiddenColumns).toEqual([]);
    expect(searchOnly.getState().selectedRowKeys).toEqual([]);
    expect(searchOnly.receivedPatches).toEqual([]);
    expect(appliedEnvelopes).toEqual([]);

    // Mixed patch applies only searchQuery and drops columns/selection fields
    publisher.setState({ searchQuery: 'North', hiddenColumns: ['name'], selectedRowKeys: ['R2'] });
    expect(searchOnly.getState().searchQuery).toBe('North');
    expect(searchOnly.getState().hiddenColumns).toEqual([]);
    expect(searchOnly.getState().selectedRowKeys).toEqual([]);
    expect(searchOnly.receivedPatches).toEqual([{ searchQuery: 'North' }]);
    expect(appliedEnvelopes.map((e) => e.state)).toEqual([{ searchQuery: 'North' }]);

    // Subscriber search update propagates back to publisher without leaking selection
    searchOnly.setState({ searchQuery: 'South', selectedRowKeys: ['SUB-ONLY'] });
    expect(publisher.getState().searchQuery).toBe('South');
    expect(publisher.getState().selectedRowKeys).toEqual(['R2']);

    syncPub.destroy();
    syncSub.destroy();
    hub.destroy?.();
  });

  it('TB63: ignores out-of-order, duplicate, and stale cross-origin envelopes while supporting pause and resume', () => {
    const createMockSyncTarget = (): TableStateSyncTarget => {
      let state: TableState = {
        version: 1,
        sorts: [],
        searchQuery: '',
        columnFilters: {},
        filterExpression: null,
        columnOrder: ['id', 'name'],
        columnWidths: {},
        hiddenColumns: [],
        pinnedColumns: {},
        pinnedRowKeys: [],
        rowOrder: [],
        selectedRowKeys: [],
        focusedRowKey: null,
        collapsedGroups: [],
      };
      return {
        getState: () => structuredClone(state),
        setState: (patch) => { state = { ...state, ...structuredClone(patch) }; },
      };
    };

    const hub = createMemoryTableSyncHub();
    const target = createMockSyncTarget();
    const appliedSeqs: Array<{ originId: string; seq: number; query?: string }> = [];
    const sync = createTableStateSync(target, {
      transport: hub,
      originId: 'receiver',
      scopes: ['search'],
      onSyncApplied: (env) => appliedSeqs.push({ originId: env.originId, seq: env.seq, query: env.state.searchQuery }),
    });

    const emit = (originId: string, seq: number, timestamp: number, searchQuery: string) => {
      hub.publish({
        kind: 'pallattu-table-state',
        version: 1,
        originId,
        seq,
        timestamp,
        state: { searchQuery },
      });
    };

    // Deliver seq 2 before seq 1 from origin-a; seq 2 wins and stale/duplicate messages are dropped
    emit('origin-a', 2, 2000, 'second');
    emit('origin-a', 1, 2500, 'first-delayed');
    emit('origin-a', 2, 3000, 'duplicate-two');
    expect(target.getState().searchQuery).toBe('second');

    // Cross-origin older timestamp is ignored; newer or equal timestamp succeeds
    emit('origin-b', 1, 1500, 'older-origin-b');
    expect(target.getState().searchQuery).toBe('second');
    emit('origin-b', 1, 2100, 'newer-origin-b');
    expect(target.getState().searchQuery).toBe('newer-origin-b');

    // Paused messages are dropped without advancing seq watermark; resumed newer message applies
    sync.pause();
    emit('origin-a', 3, 2200, 'while-paused');
    expect(target.getState().searchQuery).toBe('newer-origin-b');
    sync.resume();
    emit('origin-a', 3, 2300, 'resumed-three');
    expect(target.getState().searchQuery).toBe('resumed-three');

    expect(appliedSeqs).toEqual([
      { originId: 'origin-a', seq: 2, query: 'second' },
      { originId: 'origin-b', seq: 1, query: 'newer-origin-b' },
      { originId: 'origin-a', seq: 3, query: 'resumed-three' },
    ]);

    sync.destroy();
    hub.destroy?.();
  });

  it('TB64: releases dirty flag on out-of-scope or no-op changes while keeping real debounced edits protected', async () => {
    const createMockSyncTarget = (): TableStateSyncTarget => {
      let state: TableState = {
        version: 1,
        sorts: [],
        searchQuery: '',
        columnFilters: {},
        filterExpression: null,
        columnOrder: ['id', 'name'],
        columnWidths: {},
        hiddenColumns: [],
        pinnedColumns: {},
        pinnedRowKeys: [],
        rowOrder: [],
        selectedRowKeys: [],
        focusedRowKey: null,
        collapsedGroups: [],
      };
      const listeners = new Set<(s: TableState) => void>();
      return {
        getState: () => structuredClone(state),
        setState: (patch) => {
          state = { ...state, ...structuredClone(patch) };
          const snap = structuredClone(state);
          for (const l of listeners) l(snap);
        },
        subscribeState: (l) => {
          listeners.add(l);
          return () => listeners.delete(l);
        },
      };
    };

    const hub = createMemoryTableSyncHub();
    const target = createMockSyncTarget();
    const sync = createTableStateSync(target, {
      transport: hub,
      originId: 'local',
      scopes: ['search'],
      debounceMs: 40,
      conflictPolicy: 'ignore-remote-when-dirty',
    });

    // Out-of-scope column hide must not block the next remote search
    target.setState({ hiddenColumns: ['id'] });
    hub.publish({
      kind: 'pallattu-table-state',
      version: 1,
      originId: 'remote',
      seq: 1,
      timestamp: Date.now() + 10,
      state: { searchQuery: 'remote-after-noop' },
    });
    expect(target.getState().searchQuery).toBe('remote-after-noop');

    // Actual local search edit during debounce protects against remote overwrite
    target.setState({ searchQuery: 'local-edit' });
    hub.publish({
      kind: 'pallattu-table-state',
      version: 1,
      originId: 'remote',
      seq: 2,
      timestamp: Date.now() + 20,
      state: { searchQuery: 'remote-blocked' },
    });
    expect(target.getState().searchQuery).toBe('local-edit');

    // Wait for debounce flush; local edit publishes and remote updates are allowed again
    await new Promise((r) => setTimeout(r, 70));
    hub.publish({
      kind: 'pallattu-table-state',
      version: 1,
      originId: 'remote',
      seq: 3,
      timestamp: Date.now() + 30,
      state: { searchQuery: 'remote-after-flush' },
    });
    expect(target.getState().searchQuery).toBe('remote-after-flush');

    sync.destroy();
    hub.destroy?.();
  });

  it('TB65: extractScopedTableState emits explicit resets and applyTableStatePatch clears grouping, pivot, and calculated columns', () => {
    const emptySnapshot: TableState = {
      version: 1,
      sorts: [],
      searchQuery: '',
      columnFilters: {},
      columnOrder: ['id', 'team', 'amount'],
      columnWidths: {},
      hiddenColumns: [],
      pinnedColumns: {},
      selectedRowKeys: [],
      focusedRowKey: null,
      collapsedGroups: [],
    };
    const scoped = extractScopedTableState(emptySnapshot, ['filters', 'selection', 'grouping', 'pivot', 'calculatedColumns']);
    expect(scoped).toEqual({
      columnFilters: {},
      filterExpression: null,
      selectedRowKeys: [],
      selectionMode: 'explicit',
      excludedRowKeys: [],
      focusedRowKey: null,
      collapsedGroups: [],
      expandedGroups: [],
      groupBy: [],
      pivot: null,
      calculatedColumns: [],
    });

    const baseCols = [
      { key: 'id', label: 'ID' },
      { key: 'team', label: 'Team' },
      { key: 'amount', label: 'Amount' },
    ];
    const rt = {
      options: { rowKey: 'id', selectable: false, rows: [], columns: baseCols },
      baseColumns: baseCols,
      columns: [...baseCols, { key: 'doubled', label: 'Doubled' }],
      calculatedColumns: [{ key: 'doubled', label: 'Doubled', formula: 'amount * 2' }],
      calculatedColumnErrors: new Map(),
      messages: resolveTableMessages(),
      conditionalFormats: [],
      columnOrder: ['id', 'team', 'amount', 'doubled'],
      columnWidths: new Map(),
      hiddenColumns: new Set<string>(),
      pinnedColumns: new Map(),
      pinnedRowKeys: new Set<string>(),
      rowOrder: [],
      selectedRowKeys: new Set<string>(),
      selectionMode: 'explicit' as const,
      excludedRowKeys: new Set<string>(),
      focusedRowKey: null,
      activeCell: null,
      rangeAnchor: null,
      cellRanges: [],
      collapsedGroups: new Set<string>(['team=Alpha']),
      expandedGroups: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      columnFilterValues: new Map(),
      sorts: [],
      searchQuery: '',
      filterExpression: null,
      groupBy: ['team'],
      pivotConfig: { enabled: true, rowFields: ['team'], columnFields: [], values: [{ field: 'amount', aggFunc: 'sum' as const }] },
      pivotResult: { columns: [], rows: [], grandTotals: {}, dataRowCount: 0 },
      processedRows: [],
      remoteModel: null,
    } as unknown as TableRuntime;

    const hooks = {
      resolveColumns: () => resolveTableColumnsState(rt),
      syncColumnOrderWithColumns: () => {
        rt.columnOrder = mergeColumnOrderKeys(rt.columns, rt.columnOrder);
      },
      emitSelectionChange: () => {},
      emitStateChange: () => {},
    } as unknown as TableCoordinatorHooks;

    applyTableStatePatch(rt, hooks, scoped, false);
    expect(rt.groupBy).toBeUndefined();
    expect(rt.collapsedGroups.size).toBe(0);
    expect(rt.pivotConfig).toBeNull();
    expect(rt.pivotResult).toBeNull();
    expect(rt.calculatedColumns).toEqual([]);
    expect(rt.columns.map((c) => c.key)).toEqual(['id', 'team', 'amount']);
    expect(rt.columnOrder).toEqual(['id', 'team', 'amount']);
  });
});
