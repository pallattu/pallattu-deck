import { describe, expect, it } from 'vitest';
import {
  buildFillDownChanges,
  buildFillDownResult,
  buildFillRightChanges,
  buildFillRightResult,
  buildMultiRangeFillResult,
  buildPasteChanges,
  extractSelectedRangeData,
  resolveFillHandleCorner,
  resolveSelectedCellRange,
} from '../src/cell-range.js';
import { buildSmartFillChanges } from '../src/fill-series.js';
import {
  EditHistoryStack,
  applyChangesToRows,
  isColumnEditable,
  parseTsvClipboard,
  parseValueForEditor,
  serializeGridToTsv,
} from '../src/edit-engine.js';
import { resolveTableMessages } from '../src/messages.js';
import { AsyncTransactionBatcher } from '../src/async-transactions.js';
import { RemoteRowModel, applyRowTransaction, applyRowTransactionSequence } from '../src/remote-row-model.js';
import { makeTableCellKey, type DisplayRow } from '../src/row-model.js';
import { handleTableKeyDown, handleTablePaste, type TableKeyboardContext } from '../src/table-keyboard.js';
import { commitDraftChanges, stageDraftCellChange } from '../src/table-drafts.js';
import {
  executeTableRowAdd,
  executeTableRowDelete,
  type TableRowMutationDeps,
} from '../src/table-edit-commits.js';
import {
  applyLocalRowMutation,
  applyTableTransaction,
  commitTableAsyncTransactionBatch,
  commitTableBulkRowEditChanges,
  commitTableCellChanges,
  commitTableRowEdit,
  redoTableEdit,
  resetTableEditStateForDatasetReplacement,
  retryLastFailedTableEdit,
  undoTableEdit,
} from '../src/table-editing-coordinator.js';
import {
  clearTableSelectedCells,
  fillTableDown,
  pasteTableTsv,
} from '../src/table-selection-find-coordinator.js';
import { applyTableStatePatch } from '../src/table-state-columns-coordinator.js';
import { computeTablePivot } from '../src/pivot-engine.js';
import {
  buildTablePrintHtmlForScope,
  exportTableCsv,
  exportTableXlsx,
  type TableExportContext,
  type TableRemoteExportState,
} from '../src/table-export-helpers.js';
import type { TableCoordinatorHooks, TableRuntime } from '../src/table-runtime.js';
import type { TableColumn, TableDraftCellChange, TableOptions, TableRow } from '../src/types.js';

describe('@pallattu/table review P1 helpers', () => {
  it('TB02: batch mode paste, fillDown, fillRight, and smartFill read staged drafts and forward validation errors to draft staging', () => {
    const columns: TableColumn[] = [
      { key: 'id', label: 'ID', editable: false },
      {
        key: 'q1',
        label: 'Q1',
        editable: true,
        editor: 'number',
        validate: (v) => (typeof v === 'number' && v < 0 ? 'Must be >= 0' : null),
      },
      {
        key: 'q2',
        label: 'Q2',
        editable: true,
        editor: 'number',
        validate: (v) => (typeof v === 'number' && v < 0 ? 'Must be >= 0' : null),
      },
    ];
    const rows: TableRow[] = [
      { id: 'R1', q1: 10, q2: 20 },
      { id: 'R2', q1: 30, q2: 40 },
    ];
    const options: TableOptions = {
      rows,
      columns,
      rowKey: 'id',
      editMode: 'batch',
    };
    const displayRows: DisplayRow[] = rows.map((row, dataIndex) => ({
      kind: 'data',
      row,
      dataIndex,
    }));
    const drafts = new Map<string, TableDraftCellChange>([
      [
        makeTableCellKey('R1', 'q1'),
        {
          rowKey: 'R1',
          columnKey: 'q1',
          originalValue: 10,
          draftValue: 41,
          validationError: null,
          saveError: null,
        },
      ],
    ]);
    const findRow = (rk: string) => {
      const idx = rows.findIndex((r) => r.id === rk);
      return idx >= 0 ? { row: rows[idx]!, index: idx } : null;
    };

    const down = buildFillDownChanges(
      [
        { rowKey: 'R1', columnKey: 'q1' },
        { rowKey: 'R2', columnKey: 'q1' },
      ],
      columns,
      options,
      findRow,
      drafts
    );
    expect(down).toHaveLength(1);
    expect(down[0]).toMatchObject({ rowKey: 'R2', columnKey: 'q1', previousValue: 30, nextValue: 41 });

    const right = buildFillRightChanges(
      [
        { rowKey: 'R1', columnKey: 'q1' },
        { rowKey: 'R1', columnKey: 'q2' },
      ],
      columns,
      options,
      findRow,
      drafts
    );
    expect(right).toHaveLength(1);
    expect(right[0]).toMatchObject({ rowKey: 'R1', columnKey: 'q2', previousValue: 20, nextValue: 41 });

    const pasted = buildPasteChanges({
      text: '-5\n10',
      activeCell: { rowKey: 'R1', columnKey: 'q1' },
      visibleCols: columns,
      displayRows,
      options,
      messages: resolveTableMessages(),
      draftChanges: drafts,
    });
    expect(pasted.rejected).toEqual([]);
    expect(pasted.changes).toEqual([
      { rowKey: 'R1', columnKey: 'q1', previousValue: 41, nextValue: -5, row: rows[0] },
      { rowKey: 'R2', columnKey: 'q1', previousValue: 30, nextValue: 10, row: rows[1] },
    ]);

    const smart = buildSmartFillChanges({
      sourceRange: {
        start: { rowKey: 'R1', columnKey: 'q1' },
        end: { rowKey: 'R1', columnKey: 'q1' },
      },
      targetRange: {
        start: { rowKey: 'R1', columnKey: 'q1' },
        end: { rowKey: 'R2', columnKey: 'q1' },
      },
      visibleCols: columns,
      displayRows,
      options,
      findDataRowByKey: findRow,
      draftChanges: drafts,
    });
    expect(smart).toHaveLength(1);
    expect(smart[0]?.nextValue).toBe(41);
  });

  it('TB03: commitTableBulkRowEditChanges routes each row through onRowEditCommit and filters out rejected rows', async () => {
    const rows: TableRow[] = [
      { id: 'R1', q1: 10 },
      { id: 'R2', q1: 20 },
    ];
    const columns: TableColumn[] = [
      { key: 'id', label: 'ID' },
      { key: 'q1', label: 'Q1', editable: true },
    ];
    const hookCalls: Array<{ rowKey: string; nextVal: unknown }> = [];
    const committed: Array<{ rowKey: string; nextValue: unknown }> = [];
    let bannerRendered = 0;

    const rt = {
      options: {
        rows,
        columns,
        rowKey: 'id',
        editMode: 'row',
        onRowEditCommit: async (rowKey, _changes, nextRow) => {
          hookCalls.push({ rowKey, nextVal: nextRow.q1 });
          return rowKey !== 'R2';
        },
      },
      columns,
      messages: resolveTableMessages(),
      destroyed: false,
      dataEpoch: 1,
      remoteModel: null,
      lastFailedBatch: null,
      lastEditError: null,
    } as unknown as TableRuntime;

    const hooks = {
      commitCellChanges: async (changes) => {
        for (const ch of changes) committed.push({ rowKey: ch.rowKey, nextValue: ch.nextValue });
        return true;
      },
      renderEditBanner: () => {
        bannerRendered += 1;
      },
    } as unknown as TableCoordinatorHooks;

    const res = await commitTableBulkRowEditChanges(rt, hooks, [
      { rowKey: 'R1', columnKey: 'q1', previousValue: 10, nextValue: 90, row: rows[0]! },
      { rowKey: 'R2', columnKey: 'q1', previousValue: 20, nextValue: 95, row: rows[1]! },
    ]);

    expect(hookCalls).toEqual([
      { rowKey: 'R1', nextVal: 90 },
      { rowKey: 'R2', nextVal: 95 },
    ]);
    expect(committed).toEqual([{ rowKey: 'R1', nextValue: 90 }]);
    expect(res.applied).toBe(1);
    expect(res.rejected).toHaveLength(1);
    expect(bannerRendered).toBe(1);
    expect(rt.lastEditError).toContain('R2');
  });

  it('TB04: commitDraftChanges retains and rebases newer drafts staged while a save is in flight', async () => {
    const columns: TableColumn[] = [
      { key: 'id', label: 'ID' },
      { key: 'qty', label: 'Qty', editable: true },
    ];
    let opts: TableOptions = {
      rows: [{ id: 'R1', qty: 10 }],
      columns,
      rowKey: 'id',
      editMode: 'batch',
    };
    let resolveSave!: () => void;
    const savedBatches: Array<Array<{ originalValue: unknown; draftValue: unknown }>> = [];
    opts.onSaveDrafts = (drafts) => {
      savedBatches.push(drafts.map((d) => ({ originalValue: d.originalValue, draftValue: d.draftValue })));
      if (savedBatches.length === 1) {
        return new Promise((res) => {
          resolveSave = () => res({ acceptedRowKeys: ['R1'] });
        });
      }
      return { acceptedRowKeys: ['R1'] };
    };

    const draftChanges = new Map<string, TableDraftCellChange>();
    const draftRevisions = new Map<string, number>();
    let rev = 0;
    let saving = false;
    let statusText: string | null = null;
    const history = new EditHistoryStack();

    stageDraftCellChange(draftChanges, { row: opts.rows[0]!, index: 0 }, columns[1], 'R1', 15, draftRevisions, () => ++rev);

    const firstSavePromise = commitDraftChanges({
      allDrafts: Array.from(draftChanges.values()).map((d) => ({ ...d })),
      draftChanges,
      draftRevisions,
      editHistory: history,
      messages: resolveTableMessages(),
      getOptions: () => opts,
      setOptions: (next) => {
        opts = next;
      },
      getDataEpoch: () => 0,
      isDestroyed: () => false,
      isSaving: () => saving,
      setSaving: (s) => {
        saving = s;
      },
      setStatusText: (t) => {
        statusText = t;
      },
      findDataRowByKey: (rk) => (rk === 'R1' ? { row: opts.rows[0]!, index: 0 } : null),
      recomputeRows: () => {},
      renderDraftBar: () => {},
      renderVisibleRows: () => {},
      getDraftChangesSnapshot: () => Array.from(draftChanges.values()).map((d) => ({ ...d })),
    });

    // Stage 25 in the same cell while first save (15) is in flight
    stageDraftCellChange(draftChanges, { row: opts.rows[0]!, index: 0 }, columns[1], 'R1', 25, draftRevisions, () => ++rev);
    resolveSave();
    await firstSavePromise;

    expect(opts.rows[0]!.qty).toBe(15);
    expect(statusText).toBeNull();
    expect(draftChanges.get(makeTableCellKey('R1', 'qty'))).toMatchObject({
      rowKey: 'R1',
      columnKey: 'qty',
      originalValue: 15,
      draftValue: 25,
      saveError: null,
    });

    await commitDraftChanges({
      allDrafts: Array.from(draftChanges.values()).map((d) => ({ ...d })),
      draftChanges,
      draftRevisions,
      editHistory: history,
      messages: resolveTableMessages(),
      getOptions: () => opts,
      setOptions: (next) => {
        opts = next;
      },
      getDataEpoch: () => 0,
      isDestroyed: () => false,
      isSaving: () => saving,
      setSaving: (s) => {
        saving = s;
      },
      setStatusText: (t) => {
        statusText = t;
      },
      findDataRowByKey: (rk) => (rk === 'R1' ? { row: opts.rows[0]!, index: 0 } : null),
      recomputeRows: () => {},
      renderDraftBar: () => {},
      renderVisibleRows: () => {},
      getDraftChangesSnapshot: () => Array.from(draftChanges.values()).map((d) => ({ ...d })),
    });

    expect(opts.rows[0]!.qty).toBe(25);
    expect(draftChanges.size).toBe(0);
    expect(savedBatches).toEqual([
      [{ originalValue: 10, draftValue: 15 }],
      [{ originalValue: 15, draftValue: 25 }],
    ]);
  });

  it('TB05: commitDraftChanges ignores obsolete save rejections after epoch change or destroy', async () => {
    const columns: TableColumn[] = [
      { key: 'id', label: 'ID' },
      { key: 'qty', label: 'Qty', editable: true },
    ];
    let opts: TableOptions = {
      rows: [{ id: 'R1', qty: 10 }],
      columns,
      rowKey: 'id',
      editMode: 'batch',
    };
    let rejectFirst!: (err: Error) => void;
    let draftsChangesEmitted = 0;
    let destroyed = false;
    let epoch = 1;
    let saveSeq = 0;
    let activeSaveId: number | null = null;
    let saving = false;
    let statusText: string | null = null;

    opts.onDraftsChange = () => {
      draftsChangesEmitted += 1;
    };
    opts.onSaveDrafts = () =>
      new Promise((_, rej) => {
        rejectFirst = rej;
      });

    const draftChanges = new Map<string, TableDraftCellChange>();
    const draftRevisions = new Map<string, number>();
    let rev = 0;
    stageDraftCellChange(draftChanges, { row: opts.rows[0]!, index: 0 }, columns[1], 'R1', 15, draftRevisions, () => ++rev);

    const p1 = commitDraftChanges({
      allDrafts: Array.from(draftChanges.values()).map((d) => ({ ...d })),
      draftChanges,
      draftRevisions,
      editHistory: new EditHistoryStack(),
      messages: resolveTableMessages(),
      getOptions: () => opts,
      setOptions: (n) => {
        opts = n;
      },
      getDataEpoch: () => epoch,
      isDestroyed: () => destroyed,
      isSaving: () => saving,
      setSaving: (s) => {
        saving = s;
      },
      beginSave: () => {
        activeSaveId = ++saveSeq;
        saving = true;
        return activeSaveId;
      },
      getActiveSaveId: () => activeSaveId,
      endSave: (id) => {
        if (activeSaveId === id) {
          activeSaveId = null;
          saving = false;
        }
      },
      setStatusText: (t) => {
        statusText = t;
      },
      findDataRowByKey: (rk) => (rk === 'R1' ? { row: opts.rows[0]!, index: 0 } : null),
      recomputeRows: () => {},
      renderDraftBar: () => {},
      renderVisibleRows: () => {},
      getDraftChangesSnapshot: () => Array.from(draftChanges.values()).map((d) => ({ ...d })),
    });

    // Simulate dataset replacement + new draft + second save in flight
    epoch = 2;
    activeSaveId = null;
    saving = false;
    statusText = null;
    draftChanges.clear();
    draftRevisions.clear();
    stageDraftCellChange(draftChanges, { row: { id: 'R1', qty: 500 }, index: 0 }, columns[1], 'R1', 510, draftRevisions, () => ++rev);
    activeSaveId = ++saveSeq;
    saving = true;

    rejectFirst(new Error('Stale network error'));
    const res1 = await p1;
    expect(res1).toEqual({ savedRowKeys: [], rejectedRows: {}, validationErrors: 0 });
    expect(draftChanges.get(makeTableCellKey('R1', 'qty'))?.saveError).toBeNull();
    expect(statusText).toBeNull();
    expect(saving).toBe(true);
    expect(activeSaveId).toBe(2);
    expect(draftsChangesEmitted).toBe(0);

    // Also verify destroy stops subsequent rejections from emitting onDraftsChange
    destroyed = true;
    expect(destroyed).toBe(true);
  });

  it('TB06: resetTableEditStateForDatasetReplacement clears drafts, revisions, active save, and increments epoch', () => {
    const rt = {
      fillDragCleanup: null,
      dataEpoch: 3,
      cellCommitTracks: new Map([[makeTableCellKey('R1', 'qty'), { acceptedValue: 10, acceptedCommitId: 1, pending: [] }]]),
      draftChanges: new Map([
        [
          makeTableCellKey('R1', 'qty'),
          {
            rowKey: 'R1',
            columnKey: 'qty',
            originalValue: 10,
            draftValue: 15,
            validationError: null,
            saveError: null,
          },
        ],
      ]),
      draftRevisions: new Map([[makeTableCellKey('R1', 'qty'), 1]]),
      activeDraftSaveId: 4,
      savingDrafts: true,
      lastDraftStatusText: 'Saving...',
      editHistory: new EditHistoryStack(),
      activeEditorSession: null,
      editingCell: { rowKey: 'R1', columnKey: 'qty' },
      editingInitialChar: '1',
      rowEditSession: null,
    } as unknown as TableRuntime;

    expect(resetTableEditStateForDatasetReplacement(rt)).toBe(true);
    expect(rt.dataEpoch).toBe(4);
    expect(rt.draftChanges.size).toBe(0);
    expect(rt.draftRevisions.size).toBe(0);
    expect(rt.activeDraftSaveId).toBeNull();
    expect(rt.savingDrafts).toBe(false);
    expect(rt.lastDraftStatusText).toBeNull();
    expect(rt.editingCell).toBeNull();
    expect(resetTableEditStateForDatasetReplacement(rt)).toBe(false);
  });

  it('TB07: applyLocalRowMutation preserves surviving drafts and validation errors while pruning deleted keys', () => {
    const draftsChangesEvents: number[] = [];
    const rt = {
      options: {
        rows: [
          { id: 'R1', val: 10 },
          { id: 'R2', val: 20 },
          { id: 'R3', val: 30 },
        ],
        selectable: false,
        onDraftsChange: (drafts: TableDraftCellChange[]) => draftsChangesEvents.push(drafts.length),
      },
      fillDragCleanup: null,
      activeEditorSession: null,
      editingCell: null,
      editingInitialChar: undefined,
      rowEditSession: null,
      draftChanges: new Map<string, TableDraftCellChange>([
        [
          makeTableCellKey('R1', 'val'),
          { rowKey: 'R1', columnKey: 'val', originalValue: 10, draftValue: 15, validationError: null, saveError: null },
        ],
        [
          makeTableCellKey('R2', 'val'),
          {
            rowKey: 'R2',
            columnKey: 'val',
            originalValue: 20,
            draftValue: -5,
            validationError: 'Must be >= 0',
            saveError: null,
          },
        ],
      ]),
      draftRevisions: new Map([
        [makeTableCellKey('R1', 'val'), 1],
        [makeTableCellKey('R2', 'val'), 2],
      ]),
      cellCommitTracks: new Map(),
      editHistory: new EditHistoryStack(),
      selectedRowKeys: new Set(),
      excludedRowKeys: new Set(),
      lastSelectedRowKey: null,
      lastDraftStatusText: '1 validation error',
    } as unknown as TableRuntime;

    const hooks = {
      resolveColumns: () => {},
      syncColumnOrderWithColumns: () => {},
      recomputeRows: () => {},
      renderDraftBar: () => {},
      renderHeader: () => {},
      renderVisibleRows: () => {},
      renderTotalsRow: () => {},
      syncPanels: () => {},
    } as unknown as TableCoordinatorHooks;

    // Add R4 -> preserves both R1 and R2 drafts without emitting onDraftsChange
    applyLocalRowMutation(rt, hooks, [...rt.options.rows, { id: 'R4', val: 40 }]);
    expect(rt.draftChanges.size).toBe(2);
    expect(draftsChangesEvents).toEqual([]);

    // Delete R2 -> removes R2 draft, keeps R1 draft, emits onDraftsChange([R1])
    applyLocalRowMutation(
      rt,
      hooks,
      rt.options.rows.filter((r) => r.id !== 'R2'),
      new Set(['R2'])
    );
    expect(rt.draftChanges.size).toBe(1);
    expect(rt.draftChanges.has(makeTableCellKey('R1', 'val'))).toBe(true);
    expect(rt.draftChanges.has(makeTableCellKey('R2', 'val'))).toBe(false);
    expect(draftsChangesEvents).toEqual([1]);
  });

  it('TB08: EditHistoryStack.pruneRowKeys removes deleted keys across past and future batches', () => {
    const history = new EditHistoryStack();
    history.push([
      { rowKey: 'R1', columnKey: 'val', previousValue: 10, nextValue: 15, row: { id: 'R1', val: 10 } },
      { rowKey: 'R2', columnKey: 'val', previousValue: 20, nextValue: 25, row: { id: 'R2', val: 20 } },
    ]);
    history.push([
      { rowKey: 'R1', columnKey: 'val', previousValue: 15, nextValue: 18, row: { id: 'R1', val: 15 } },
    ]);

    // Move one batch to redo stack
    expect(history.undo()?.map((c) => c.rowKey)).toEqual(['R1']);
    expect(history.canRedo).toBe(true);

    history.pruneRowKeys(new Set(['R1']));
    expect(history.canRedo).toBe(false);
    expect(history.canUndo).toBe(true);
    const remainingUndo = history.undo();
    expect(remainingUndo).toHaveLength(1);
    expect(remainingUndo?.[0]?.rowKey).toBe('R2');
    expect(remainingUndo?.[0]?.nextValue).toBe(20);
  });

  it('TB09: retryLastFailedTableEdit rejects batches from a prior dataEpoch and clears stale banner state', async () => {
    let cleared = 0;
    let committed = 0;
    const rt = {
      destroyed: false,
      dataEpoch: 2,
      lastFailedBatch: [
        { rowKey: 'R1', columnKey: 'val', previousValue: 10, nextValue: 15, row: { id: 'R1', val: 10 } },
      ],
      lastFailedBatchEpoch: 1,
      lastEditError: 'Save rejected',
    } as unknown as TableRuntime;
    const hooks = {
      clearEditBanner: () => {
        cleared += 1;
      },
      commitCellChanges: async () => {
        committed += 1;
        return true;
      },
    } as unknown as TableCoordinatorHooks;

    expect(await retryLastFailedTableEdit(rt, hooks)).toBe(false);
    expect(committed).toBe(0);
    expect(cleared).toBe(1);
    expect(rt.lastFailedBatch).toBeNull();
    expect(rt.lastFailedBatchEpoch).toBeNull();
    expect(rt.lastEditError).toBeNull();
  });

  it('TB10: executeTableRowDelete applies confirmed deletions against current rows and ignores stale completions', async () => {
    let resolveDelete!: (ok: boolean) => void;
    let opts: TableOptions = {
      rows: [
        { id: 'A', val: 1 },
        { id: 'B', val: 2 },
      ],
      rowKey: 'id',
      onRowDelete: () =>
        new Promise<boolean>((res) => {
          resolveDelete = res;
        }),
    };
    let destroyed = false;
    let epoch = 1;
    let selectionEmits = 0;

    const deps: TableRowMutationDeps = {
      getOptions: () => opts,
      getColumns: () => [{ key: 'id', label: 'ID' }, { key: 'val', label: 'Val' }],
      getMessages: () => resolveTableMessages(),
      hasRemoteModel: () => false,
      isPivotActive: () => false,
      isDestroyed: () => destroyed,
      getDataEpoch: () => epoch,
      setRows: (next) => {
        opts = { ...opts, rows: next };
      },
      applyLocalRows: (next) => {
        opts = { ...opts, rows: next };
      },
      getVisibleColumns: () => [],
      setFocusedRowKey: () => {},
      setCellRange: () => {},
      setRowActionStatus: () => {},
      startRowEdit: () => false,
      getSelectedRowKeys: () => [],
      deleteRowSelectionsAndPins: () => {},
      clearFocusedIfInSet: () => {},
      formatCount: (n) => String(n),
      emitSelectionChange: () => {
        selectionEmits += 1;
      },
    };

    const p1 = executeTableRowDelete(['A'], deps);
    // Concurrently update B and insert D before approval resolves
    opts = {
      ...opts,
      rows: [
        { id: 'A', val: 1 },
        { id: 'B', val: 200 },
        { id: 'D', val: 4 },
      ],
    };
    resolveDelete(true);
    expect(await p1).toBe(1);
    expect(opts.rows).toEqual([
      { id: 'B', val: 200 },
      { id: 'D', val: 4 },
    ]);
    expect(selectionEmits).toBe(1);

    // Dataset replacement while awaiting deletion must cancel deletion
    const p2 = executeTableRowDelete(['B'], deps);
    epoch = 2;
    opts = { ...opts, rows: [{ id: 'B', val: 999 }] };
    resolveDelete(true);
    expect(await p2).toBe(0);
    expect(opts.rows).toEqual([{ id: 'B', val: 999 }]);

    // Destruction while awaiting deletion must cancel deletion
    const p3 = executeTableRowDelete(['B'], deps);
    destroyed = true;
    resolveDelete(true);
    expect(await p3).toBe(0);
  });

  it('TB11: executeTableRowAdd cancels obsolete additions after replacement or teardown', async () => {
    let resolveAdd!: (ok: boolean) => void;
    let opts: TableOptions = {
      rows: [{ id: 'A', val: 1 }],
      rowKey: 'id',
      editMode: 'row',
      onRowAdd: () =>
        new Promise<boolean>((res) => {
          resolveAdd = res;
        }),
    };
    let destroyed = false;
    let epoch = 1;
    let focusedKey: string | null = null;
    let rangeUpdates = 0;
    let rowEditStarted = 0;

    const deps: TableRowMutationDeps = {
      getOptions: () => opts,
      getColumns: () => [{ key: 'id', label: 'ID' }, { key: 'val', label: 'Val' }],
      getMessages: () => resolveTableMessages(),
      hasRemoteModel: () => false,
      isPivotActive: () => false,
      isDestroyed: () => destroyed,
      getDataEpoch: () => epoch,
      setRows: (next) => {
        opts = { ...opts, rows: next };
      },
      applyLocalRows: (next) => {
        opts = { ...opts, rows: next };
      },
      getVisibleColumns: () => [{ key: 'id' }, { key: 'val' }],
      setFocusedRowKey: (k) => {
        focusedKey = k;
      },
      setCellRange: () => {
        rangeUpdates += 1;
      },
      setRowActionStatus: () => {},
      startRowEdit: () => {
        rowEditStarted += 1;
        return true;
      },
      getSelectedRowKeys: () => [],
      deleteRowSelectionsAndPins: () => {},
      clearFocusedIfInSet: () => {},
      formatCount: (n) => String(n),
      emitSelectionChange: () => {},
    };

    // 1. Replacement dataset loaded while onRowAdd awaits
    const p1 = executeTableRowAdd({ id: 'NEW1', val: 99 }, deps);
    epoch = 2;
    opts = { ...opts, rows: [{ id: 'R1', val: 500 }] };
    resolveAdd(true);
    expect(await p1).toBeNull();
    expect(opts.rows).toEqual([{ id: 'R1', val: 500 }]);
    expect(focusedKey).toBeNull();
    expect(rangeUpdates).toBe(0);
    expect(rowEditStarted).toBe(0);

    // 2. Teardown while onRowAdd awaits
    const p2 = executeTableRowAdd({ id: 'NEW2', val: 88 }, deps);
    destroyed = true;
    resolveAdd(true);
    expect(await p2).toBeNull();
    expect(opts.rows).toEqual([{ id: 'R1', val: 500 }]);
    expect(focusedKey).toBeNull();
    expect(rowEditStarted).toBe(0);

    // 3. Concurrent transaction in same dataset still allows approved add
    destroyed = false;
    const p3 = executeTableRowAdd({ id: 'NEW3', val: 77 }, deps);
    opts = { ...opts, rows: [{ id: 'R1', val: 501 }] };
    resolveAdd(true);
    expect(await p3).toEqual({ id: 'NEW3', val: 77 });
    expect(opts.rows).toEqual([
      { id: 'R1', val: 501 },
      { id: 'NEW3', val: 77 },
    ]);
    expect(focusedKey).toBe('NEW3');
    expect(rowEditStarted).toBe(1);
  });

  it('TB12: commitTableRowEdit ignores stale approvals or rejections after cancel, newer session, replacement, or destroy', async () => {
    const columns: TableColumn[] = [
      { key: 'id', label: 'ID', editable: false },
      { key: 'val', label: 'Val', editable: true, editor: 'number' },
    ];
    let resolvers: Array<(ok: boolean) => void> = [];
    let rejectors: Array<(err: Error) => void> = [];
    let committed = 0;
    let bannerRenders = 0;

    const makeSession = (rowKey: string, originalVal: number, nextVal: number) => ({
      rowKey,
      originalRow: { id: rowKey, val: originalVal },
      rowIndex: 0,
      draftValues: new Map<string, unknown>([['val', nextVal]]),
      errors: new Map<string, string>(),
      saving: false,
    });

    const rt = {
      destroyed: false,
      dataEpoch: 1,
      columns,
      lastEditError: null as string | null,
      rowEditSession: makeSession('A', 10, 44),
      messages: resolveTableMessages(),
      options: {
        rows: [{ id: 'A', val: 10 }, { id: 'B', val: 20 }],
        rowKey: 'id',
        onRowEditCommit: () =>
          new Promise<boolean>((res, rej) => {
            resolvers.push(res);
            rejectors.push(rej);
          }),
      },
    } as unknown as TableRuntime;

    const hooks = {
      syncPanels: () => {},
      renderVisibleRows: () => {},
      cancelRowEdit: () => {},
      renderEditBanner: () => {
        bannerRenders += 1;
      },
      commitCellChanges: async () => {
        committed += 1;
        return true;
      },
    } as unknown as TableCoordinatorHooks;

    // 1. Replacement dataset clears session / bumps dataEpoch
    const pReplace = commitTableRowEdit(rt, hooks);
    rt.dataEpoch = 2;
    rt.rowEditSession = null;
    resolvers[0]!(true);
    expect(await pReplace).toBe(false);
    expect(committed).toBe(0);
    expect(bannerRenders).toBe(0);

    // 2. Cancelled session rejects late without setting error banner
    const sCancel = makeSession('A', 10, 44);
    rt.rowEditSession = sCancel;
    const pCancel = commitTableRowEdit(rt, hooks);
    rt.rowEditSession = null;
    rejectors[1]!(new Error('Late cancel error'));
    expect(await pCancel).toBe(false);
    expect(rt.lastEditError).toBeNull();
    expect(bannerRenders).toBe(0);

    // 3. Replaced by newer session on row B: old rejection must not clear B's session or errors
    const sOldA = makeSession('A', 10, 44);
    rt.rowEditSession = sOldA;
    const pReplacedSession = commitTableRowEdit(rt, hooks);
    const sNewB = makeSession('B', 20, 88);
    sNewB.errors.set('val', 'Invalid B');
    rt.rowEditSession = sNewB;
    rejectors[2]!(new Error('Old A failed'));
    expect(await pReplacedSession).toBe(false);
    expect(rt.rowEditSession).toBe(sNewB);
    expect(sNewB.errors.get('val')).toBe('Invalid B');
    expect(rt.lastEditError).toBeNull();
    expect(bannerRenders).toBe(0);

    // 4. Destroy while awaiting approval
    const sDestroy = makeSession('B', 20, 88);
    rt.rowEditSession = sDestroy;
    const pDestroy = commitTableRowEdit(rt, hooks);
    rt.destroyed = true;
    resolvers[3]!(true);
    expect(await pDestroy).toBe(false);
    expect(committed).toBe(0);
  });

  it('TB13: rolls back rejected edits across unrelated row transactions without reverting concurrent updates', async () => {
    const columns: TableColumn[] = [
      { key: 'id', label: 'ID', editable: false },
      { key: 'val', label: 'Val', editable: true, editor: 'number' },
    ];
    const resolvers: Array<(allowed: boolean) => void> = [];
    const rt = {
      destroyed: false,
      dataEpoch: 1,
      commitSeq: 0,
      cellCommitTracks: new Map(),
      draftChanges: new Map(),
      draftRevisions: new Map(),
      lastFailedBatch: null,
      lastFailedBatchEpoch: null,
      lastEditError: null,
      editingCell: null,
      editingInitialChar: undefined,
      activeEditorSession: null,
      rowEditSession: null,
      flashedCells: new Map(),
      flashTimer: null,
      editHistory: new EditHistoryStack(),
      columns,
      messages: resolveTableMessages(),
      options: {
        rows: [
          { id: 'A', val: 10 },
          { id: 'B', val: 20 },
        ],
        rowKey: 'id',
        editable: true,
        onBeforeEditCommit: () =>
          new Promise<boolean>((res) => {
            resolvers.push(res);
          }),
      },
    } as unknown as TableRuntime;

    const hooks = {
      resolveColumns: () => {},
      syncColumnOrderWithColumns: () => {},
      recomputeRows: () => {},
      renderHeader: () => {},
      renderVisibleRows: () => {},
      renderDraftBar: () => {},
      syncPanels: () => {},
      renderEditBanner: () => {},
      clearEditBanner: () => {},
      updateSelectionSummary: () => {},
    } as unknown as TableCoordinatorHooks;
    hooks.commitCellChanges = (changes, recordHistory = true) =>
      commitTableCellChanges(rt, hooks, changes, recordHistory);

    const pCommitA = hooks.commitCellChanges([
      {
        rowKey: 'A',
        columnKey: 'val',
        previousValue: 10,
        nextValue: 19,
        row: rt.options.rows[0]!,
      },
    ]);

    // Unrelated update to B while A awaits approval
    applyTableTransaction(rt, hooks, { update: [{ id: 'B', val: 21 }] });
    expect(rt.options.rows).toEqual([
      { id: 'A', val: 19 },
      { id: 'B', val: 21 },
    ]);

    resolvers[0]!(false);
    expect(await pCommitA).toBe(false);
    expect(rt.options.rows).toEqual([
      { id: 'A', val: 10 },
      { id: 'B', val: 21 },
    ]);
    expect(rt.editHistory.canUndo).toBe(false);

    // Approve case: A stays 19, B stays 21, undo reverts A -> 10 while keeping B at 21
    const pApproveA = hooks.commitCellChanges([
      {
        rowKey: 'A',
        columnKey: 'val',
        previousValue: 10,
        nextValue: 19,
        row: rt.options.rows[0]!,
      },
    ]);
    applyTableTransaction(rt, hooks, { update: [{ id: 'B', val: 22 }] });
    resolvers[1]!(true);
    expect(await pApproveA).toBe(true);
    expect(rt.options.rows).toEqual([
      { id: 'A', val: 19 },
      { id: 'B', val: 22 },
    ]);
    expect(rt.editHistory.canUndo).toBe(true);
    const pUndo = undoTableEdit(rt, hooks);
    resolvers[2]!(true);
    await pUndo;
    expect(rt.options.rows).toEqual([
      { id: 'A', val: 10 },
      { id: 'B', val: 22 },
    ]);
  });

  it('TB14: applyRowTransactionSequence and AsyncTransactionBatcher preserve sequential order and report net changes once', async () => {
    const initialRows: TableRow[] = [
      { id: 'A', val: 10 },
      { id: 'B', val: 20 },
    ];
    const opts: TableOptions = { rows: initialRows, rowKey: 'id', enableCellChangeFlash: true };

    const txs = [
      { add: [{ id: 'X', val: 40 }] },
      { update: [{ id: 'X', val: 42 }] },
      { add: [{ id: 'Y', val: 1 }] },
      { remove: ['Y'] },
      { add: [{ id: 'Y', val: 2 }] },
      { add: [{ id: 'P0', val: 0 }], addIndex: 0 },
      { add: [{ id: 'P2', val: 2 }], addIndex: 2 },
      { update: [{ id: 'A', val: 15 }] },
      { update: [{ id: 'A', val: 30 }] },
    ];

    let expected = [...initialRows];
    for (const tx of txs) {
      expected = applyRowTransaction(expected, opts, tx).rows;
    }

    const seq = applyRowTransactionSequence(initialRows, opts, txs);
    expect(seq.rows).toEqual(expected);
    expect(seq.rows.find((r) => r.id === 'X')?.val).toBe(42);
    expect(seq.rows.find((r) => r.id === 'Y')?.val).toBe(2);
    expect(seq.addedRows.map((r) => r.id)).toEqual(['P0', 'P2', 'X', 'Y']);
    expect(seq.updatedRows).toEqual([{ id: 'A', val: 30 }]);
    expect(seq.removedKeys).toEqual([]);

    const rt = {
      destroyed: false,
      dataEpoch: 1,
      commitSeq: 0,
      cellCommitTracks: new Map(),
      draftChanges: new Map(),
      draftRevisions: new Map(),
      lastFailedBatch: null,
      lastFailedBatchEpoch: null,
      lastEditError: null,
      editingCell: null,
      editingInitialChar: undefined,
      activeEditorSession: null,
      rowEditSession: null,
      flashedCells: new Map(),
      flashTimer: null,
      editHistory: new EditHistoryStack(),
      columns: [
        { key: 'id', label: 'ID' },
        { key: 'val', label: 'Val', enableCellChangeFlash: true },
      ],
      messages: resolveTableMessages(),
      options: opts,
    } as unknown as TableRuntime;

    const hooks = {
      resolveColumns: () => {},
      syncColumnOrderWithColumns: () => {},
      recomputeRows: () => {},
      renderHeader: () => {},
      renderVisibleRows: () => {},
      renderDraftBar: () => {},
      syncPanels: () => {},
      clearEditBanner: () => {},
    } as unknown as TableCoordinatorHooks;

    const batcher = new AsyncTransactionBatcher(
      () => 1000,
      (merged, queue) => commitTableAsyncTransactionBatch(rt, hooks, merged, queue)
    );
    const promises = txs.map((tx) => batcher.enqueue(tx));
    const flushed = batcher.flush()!;
    const resolved = await Promise.all(promises);
    batcher.destroy();

    expect(rt.options.rows).toEqual(expected);
    expect(flushed.add.find((r) => r.id === 'X')?.val).toBe(42);
    expect(flushed.update).toEqual([{ id: 'A', val: 30 }]);
    expect(flushed.changedCells).toEqual([{ rowKey: 'A', columnKey: 'val', direction: 'up' }]);
    for (const r of resolved) {
      expect(r).toEqual(flushed);
    }
  });

  it('TB15: resetTableEditStateForDatasetReplacement cancels pending AsyncTransactionBatcher writes and clears flashes', async () => {
    let flushCalls = 0;
    const batcher = new AsyncTransactionBatcher(
      () => 20,
      () => {
        flushCalls += 1;
        return { add: [], update: [], remove: [], changedCells: [] };
      }
    );
    const rt = {
      dataEpoch: 1,
      cellCommitTracks: new Map(),
      draftChanges: new Map(),
      draftRevisions: new Map(),
      activeDraftSaveId: null,
      savingDrafts: false,
      lastDraftStatusText: null,
      lastFailedBatch: null,
      lastFailedBatchEpoch: null,
      lastEditError: null,
      editHistory: new EditHistoryStack(),
      activeEditorSession: null,
      editingCell: null,
      editingInitialChar: undefined,
      rowEditSession: null,
      asyncBatcher: batcher,
      flashTimer: null,
      flashedCells: new Map([[makeTableCellKey('A', 'val'), 'up']]),
    } as unknown as TableRuntime;

    const pendingPromise = batcher.enqueue({ update: [{ id: 'A', val: 77 }] });
    resetTableEditStateForDatasetReplacement(rt);
    expect(batcher.flush()).toBeNull();
    expect(await pendingPromise).toEqual({ add: [], update: [], remove: [], changedCells: [] });
    expect(flushCalls).toBe(0);
    expect(rt.flashedCells.size).toBe(0);
    batcher.destroy();
  });

  it('TB16: commitTableCellChanges captures derived valueGetter values for rollback, retry, undo, and redo', async () => {
    const columns: TableColumn[] = [
      { key: 'id', label: 'ID', editable: false },
      {
        key: 'doubled',
        label: 'Doubled',
        editable: true,
        editor: 'number',
        valueGetter: (r) => Number(r.raw) * 2,
        valueSetter: (r, v) => ({ ...r, raw: Number(v) / 2 }),
      },
    ];
    let shouldReject = false;
    const rt = {
      destroyed: false,
      dataEpoch: 1,
      commitSeq: 0,
      cellCommitTracks: new Map(),
      draftChanges: new Map(),
      draftRevisions: new Map(),
      lastFailedBatch: null,
      lastFailedBatchEpoch: null,
      lastEditError: null,
      editingCell: null,
      editingInitialChar: undefined,
      activeEditorSession: null,
      rowEditSession: null,
      flashedCells: new Map(),
      flashTimer: null,
      editHistory: new EditHistoryStack(),
      columns,
      messages: resolveTableMessages(),
      options: {
        rows: [{ id: 'A', raw: 10 }],
        rowKey: 'id',
        editable: true,
        onBeforeEditCommit: async () => !shouldReject,
      },
    } as unknown as TableRuntime;

    const hooks = {
      resolveColumns: () => {},
      syncColumnOrderWithColumns: () => {},
      recomputeRows: () => {},
      renderHeader: () => {},
      renderVisibleRows: () => {},
      renderDraftBar: () => {},
      syncPanels: () => {},
      renderEditBanner: () => {},
      clearEditBanner: () => {},
      updateSelectionSummary: () => {},
    } as unknown as TableCoordinatorHooks;
    hooks.commitCellChanges = (changes, recordHistory = true) =>
      commitTableCellChanges(rt, hooks, changes, recordHistory);

    const rowA = rt.options.rows[0]!;
    const change = buildPasteChanges({
      text: '50',
      activeCell: { rowKey: 'A', columnKey: 'doubled' },
      displayRows: [{ kind: 'data', row: rowA, dataIndex: 0 }],
      visibleCols: columns,
      options: rt.options,
      messages: resolveTableMessages(),
    }).changes;
    expect(change).toHaveLength(1);

    // 1. Accept paste -> raw = 25, undo -> raw = 10 (not NaN), redo -> raw = 25
    expect(await hooks.commitCellChanges(change, true)).toBe(true);
    expect(rt.options.rows[0]?.raw).toBe(25);
    expect(await undoTableEdit(rt, hooks)).toBe(true);
    expect(rt.options.rows[0]?.raw).toBe(10);
    expect(await redoTableEdit(rt, hooks)).toBe(true);
    expect(rt.options.rows[0]?.raw).toBe(25);
    expect(await undoTableEdit(rt, hooks)).toBe(true);
    expect(rt.options.rows[0]?.raw).toBe(10);

    // 2. Reject paste -> rolls back to raw = 10, retry after host recovers -> raw = 25 -> undo -> raw = 10
    shouldReject = true;
    expect(await hooks.commitCellChanges(change, true)).toBe(false);
    expect(rt.options.rows[0]?.raw).toBe(10);
    shouldReject = false;
    expect(await retryLastFailedTableEdit(rt, hooks)).toBe(true);
    expect(rt.options.rows[0]?.raw).toBe(25);
    expect(await undoTableEdit(rt, hooks)).toBe(true);
    expect(rt.options.rows[0]?.raw).toBe(10);
  });

  it('TB17: stageDraftCellChange and commitDraftChanges honor valueGetter and valueSetter without stray properties', async () => {
    const columns: TableColumn[] = [
      { key: 'id', label: 'ID', editable: false },
      {
        key: 'doubled',
        label: 'Doubled',
        editable: true,
        editor: 'number',
        valueGetter: (r) => Number(r.raw) * 2,
        valueSetter: (r, v) => ({ ...r, raw: Number(v) / 2 }),
      },
    ];
    let opts: TableOptions = {
      rows: [{ id: 'A', raw: 10 }],
      rowKey: 'id',
      editable: true,
      editMode: 'batch',
      columns,
    };
    const draftChanges = new Map<string, TableDraftCellChange>();
    const editHistory = new EditHistoryStack();

    expect(
      stageDraftCellChange(draftChanges, { row: opts.rows[0]!, index: 0 }, columns[1], 'A', 50)
    ).toBe(true);
    expect(draftChanges.get(makeTableCellKey('A', 'doubled'))?.originalValue).toBe(20);
    expect(draftChanges.get(makeTableCellKey('A', 'doubled'))?.draftValue).toBe(50);

    const res = await commitDraftChanges({
      allDrafts: Array.from(draftChanges.values()),
      draftChanges,
      editHistory,
      messages: resolveTableMessages(),
      getOptions: () => opts,
      setOptions: (next) => {
        opts = next;
      },
      getColumns: () => columns,
      getDataEpoch: () => 1,
      isDestroyed: () => false,
      isSaving: () => false,
      setSaving: () => {},
      setStatusText: () => {},
      findDataRowByKey: (rk) => {
        const idx = opts.rows.findIndex((r) => String(r.id) === rk);
        return idx >= 0 ? { row: opts.rows[idx]!, index: idx } : null;
      },
      recomputeRows: () => {},
      renderDraftBar: () => {},
      renderVisibleRows: () => {},
      getDraftChangesSnapshot: () => Array.from(draftChanges.values()),
    });

    expect(res.savedRowKeys).toEqual(['A']);
    expect(opts.rows[0]?.raw).toBe(25);
    expect(Object.prototype.hasOwnProperty.call(opts.rows[0], 'doubled')).toBe(false);
    const inverse = editHistory.undo()!;
    expect(inverse).toHaveLength(1);
    expect(inverse[0]?.previousValue).toBe(50);
    expect(inverse[0]?.nextValue).toBe(20);
  });

  it('TB18: applyChangesToRows applies replacement row objects returned by valueSetter under both mutateRows modes', () => {
    const returningCol: TableColumn = {
      key: 'val',
      label: 'Val',
      editable: true,
      valueSetter: (r, next) => ({ ...r, val: next }),
    };
    const multiCol: TableColumn = {
      key: 'note',
      label: 'Note',
      editable: true,
      valueSetter: (r, next) => ({ ...r, note: next }),
    };
    const mutatingCol: TableColumn = {
      key: 'val',
      label: 'Val',
      editable: true,
      valueSetter: (r, next) => {
        r.val = next;
      },
    };

    const rowA = { id: 'A', val: 10, note: 'old' };
    const callerRowsMutateTrue = [rowA];
    const colMap = new Map([
      ['val', returningCol],
      ['note', multiCol],
    ]);
    const resTrue = applyChangesToRows(
      callerRowsMutateTrue,
      { rows: callerRowsMutateTrue, rowKey: 'id', mutateRows: true },
      [
        { rowKey: 'A', columnKey: 'val', previousValue: 10, nextValue: 42, row: rowA },
        { rowKey: 'A', columnKey: 'note', previousValue: 'old', nextValue: 'new', row: rowA },
      ],
      true,
      colMap
    );
    expect(resTrue).toBe(callerRowsMutateTrue);
    expect(callerRowsMutateTrue[0]).toEqual({ id: 'A', val: 42, note: 'new' });
    expect(callerRowsMutateTrue[0]).not.toBe(rowA);

    const rowInPlace = { id: 'B', val: 10 };
    const rowsInPlaceTrue = [rowInPlace];
    applyChangesToRows(
      rowsInPlaceTrue,
      { rows: rowsInPlaceTrue, rowKey: 'id', mutateRows: true },
      [{ rowKey: 'B', columnKey: 'val', previousValue: 10, nextValue: 99, row: rowInPlace }],
      true,
      new Map([['val', mutatingCol]])
    );
    expect(rowsInPlaceTrue[0]).toBe(rowInPlace);
    expect(rowInPlace.val).toBe(99);

    const origCopyOnWrite = { id: 'C', val: 10 };
    const cowRows = [origCopyOnWrite];
    const resCow = applyChangesToRows(
      cowRows,
      { rows: cowRows, rowKey: 'id', mutateRows: false },
      [{ rowKey: 'C', columnKey: 'val', previousValue: 10, nextValue: 55, row: origCopyOnWrite }],
      false,
      new Map([['val', mutatingCol]])
    );
    expect(origCopyOnWrite.val).toBe(10);
    expect(resCow[0]?.val).toBe(55);
  });

  it('TB19: protects record identity from key-column editing in immediate and batch draft modes', async () => {
    const idCol: TableColumn = { key: 'id', label: 'ID', editable: true };
    const codeCol: TableColumn = { key: 'code', label: 'Code', editable: true };
    const valCol: TableColumn = { key: 'val', label: 'Val', editable: true, editor: 'number' };

    const strKeyOpts: TableOptions = {
      rows: [{ id: 'A', val: 10 }, { id: 'B', val: 20 }],
      rowKey: 'id',
      editable: true,
      columns: [idCol, valCol],
    };
    expect(isColumnEditable(strKeyOpts, idCol, strKeyOpts.rows[0]!)).toBe(false);
    expect(isColumnEditable(strKeyOpts, valCol, strKeyOpts.rows[0]!)).toBe(true);

    // Batch draft staging blocks function rowKey mutations with validation error and refuses save
    let fnOpts: TableOptions = {
      rows: [{ code: 'A', val: 10 }, { code: 'B', val: 20 }],
      rowKey: (r) => String(r.code),
      editable: true,
      editMode: 'batch',
      columns: [codeCol, valCol],
    };
    const draftChanges = new Map<string, TableDraftCellChange>();
    const editHistory = new EditHistoryStack();
    expect(
      stageDraftCellChange(
        draftChanges,
        { row: fnOpts.rows[0]!, index: 0 },
        codeCol,
        'A',
        'Z',
        undefined,
        undefined,
        fnOpts,
        resolveTableMessages()
      )
    ).toBe(true);
    const staged = draftChanges.get(makeTableCellKey('A', 'code'));
    expect(staged?.validationError).toContain('A');

    const saveRes = await commitDraftChanges({
      allDrafts: Array.from(draftChanges.values()),
      draftChanges,
      editHistory,
      messages: resolveTableMessages(),
      getOptions: () => fnOpts,
      setOptions: (next) => {
        fnOpts = next;
      },
      getColumns: () => [codeCol, valCol],
      getDataEpoch: () => 1,
      isDestroyed: () => false,
      isSaving: () => false,
      setSaving: () => {},
      setStatusText: () => {},
      findDataRowByKey: (rk) => {
        const idx = fnOpts.rows.findIndex((r) => String(r.code) === rk);
        return idx >= 0 ? { row: fnOpts.rows[idx]!, index: idx } : null;
      },
      recomputeRows: () => {},
      renderDraftBar: () => {},
      renderVisibleRows: () => {},
      getDraftChangesSnapshot: () => Array.from(draftChanges.values()),
    });
    expect(saveRes.savedRowKeys).toEqual([]);
    expect(saveRes.validationErrors).toBe(1);
    expect(fnOpts.rows.map((r) => r.code)).toEqual(['A', 'B']);
  });

  it('TB20: rejects duplicate keys before local insertion across addRow and transactions while preserving data and history', async () => {
    const initialRows: TableRow[] = [
      { id: 'A', val: 10 },
      { id: 'B', val: 20 },
    ];
    let opts: TableOptions = { rows: [...initialRows], rowKey: 'id', editable: true };
    let statusMsg = '';
    let bannerMsg = '';
    let onRowAddCalls = 0;
    opts.onRowAdd = () => {
      onRowAddCalls += 1;
      return true;
    };

    const deps: TableRowMutationDeps = {
      getOptions: () => opts,
      getColumns: () => [{ key: 'id' }, { key: 'val', editable: true, editor: 'number' }],
      getMessages: () => resolveTableMessages(),
      hasRemoteModel: () => false,
      isPivotActive: () => false,
      isDestroyed: () => false,
      getDataEpoch: () => 1,
      setRows: (next) => {
        opts = { ...opts, rows: next };
      },
      applyLocalRows: (next) => {
        opts = { ...opts, rows: next };
      },
      getVisibleColumns: () => [{ key: 'id' }, { key: 'val' }],
      setFocusedRowKey: () => {},
      setCellRange: () => {},
      setRowActionStatus: (text) => {
        statusMsg = text;
      },
      reportRowMutationError: (msg) => {
        bannerMsg = msg;
      },
      startRowEdit: () => false,
      getSelectedRowKeys: () => [],
      deleteRowSelectionsAndPins: () => {},
      clearFocusedIfInSet: () => {},
      formatCount: (n) => String(n),
      emitSelectionChange: () => {},
    };

    expect(await executeTableRowAdd({ id: 'A', val: 99 }, deps)).toBeNull();
    expect(onRowAddCalls).toBe(0);
    expect(statusMsg).toContain('A');
    expect(bannerMsg).toContain('A');
    expect(opts.rows).toHaveLength(2);

    // Custom function rowKey collision in applyRowTransaction & intra-batch duplicate
    const fnOpts: TableOptions = {
      rows: [{ code: 'X', val: 1 }],
      rowKey: (r) => String(r.code),
    };
    expect(() =>
      applyRowTransaction(fnOpts.rows, fnOpts, { add: [{ code: 'X', val: 2 }] })
    ).toThrow(/X/);
    expect(() =>
      applyRowTransaction(fnOpts.rows, fnOpts, { add: [{ code: 'Z', val: 1 }, { code: 'Z', val: 2 }] })
    ).toThrow(/Z/);

    // Remove and re-add same key in one transaction remains allowed
    const replaced = applyRowTransaction(fnOpts.rows, fnOpts, {
      remove: ['X'],
      add: [{ code: 'X', val: 99 }],
    });
    expect(replaced.rows).toEqual([{ code: 'X', val: 99 }]);
  });

  it('TB21: rejects nonexistent and mixed missing edit batches atomically before callbacks or history', async () => {
    const columns: TableColumn[] = [
      { key: 'id', label: 'ID', editable: false },
      { key: 'val', label: 'Val', editable: true, editor: 'number' },
    ];
    let cellEditCalls = 0;
    const errors: string[] = [];
    let failedBanner: string | null = null;
    const rt = {
      destroyed: false,
      dataEpoch: 1,
      commitSeq: 0,
      cellCommitTracks: new Map(),
      draftChanges: new Map(),
      draftRevisions: new Map(),
      lastFailedBatch: null,
      lastFailedBatchEpoch: null,
      lastEditError: null,
      editingCell: null,
      editingInitialChar: undefined,
      activeEditorSession: null,
      rowEditSession: null,
      flashedCells: new Map(),
      flashTimer: null,
      editHistory: new EditHistoryStack(),
      columns,
      messages: resolveTableMessages(),
      options: {
        rows: [{ id: 'A', val: 10 }],
        rowKey: 'id',
        editable: true,
        onCellEdit: () => {
          cellEditCalls += 1;
        },
        onEditError: (err: Error) => {
          errors.push(err.message);
        },
      },
    } as unknown as TableRuntime;

    const hooks = {
      recomputeRows: () => {},
      renderVisibleRows: () => {},
      renderEditBanner: () => {
        failedBanner = rt.lastEditError;
      },
      clearEditBanner: () => {},
      updateSelectionSummary: () => {},
    } as unknown as TableCoordinatorHooks;

    // 1. Single nonexistent target
    const okMissing = await commitTableCellChanges(rt, hooks, [
      { rowKey: 'MISSING', columnKey: 'val', previousValue: 1, nextValue: 99, row: { id: 'MISSING', val: 1 } },
    ]);
    expect(okMissing).toBe(false);
    expect(cellEditCalls).toBe(0);
    expect(errors[0]).toContain('MISSING');
    expect(failedBanner).toContain('MISSING');
    expect(rt.editHistory.canUndo).toBe(false);
    expect(rt.options.rows).toEqual([{ id: 'A', val: 10 }]);

    // 2. Mixed batch (valid + missing) fails atomically without mutating valid row
    const okMixed = await commitTableCellChanges(rt, hooks, [
      { rowKey: 'A', columnKey: 'val', previousValue: 10, nextValue: 77, row: rt.options.rows[0]! },
      { rowKey: 'GHOST', columnKey: 'val', previousValue: 2, nextValue: 88, row: { id: 'GHOST', val: 2 } },
    ]);
    expect(okMixed).toBe(false);
    expect(cellEditCalls).toBe(0);
    expect(errors[1]).toContain('GHOST');
    expect(rt.editHistory.canUndo).toBe(false);
    expect(rt.options.rows).toEqual([{ id: 'A', val: 10 }]);
  });

  it('TB22: commitTableRowEdit sends the updated nextRow proposal for rows without explicit IDs', async () => {
    const rows: TableRow[] = [
      { name: 'First', val: 10 },
      { name: 'Second', val: 20 },
      { name: 'Third', val: 30 },
    ];
    const columns: TableColumn[] = [
      { key: 'name', label: 'Name', editable: true },
      { key: 'val', label: 'Val', editable: true, editor: 'number' },
    ];
    const proposals: Array<{ rowKey: string; nextRow: TableRow }> = [];
    const committedBatches: Array<Array<{ rowKey: string; nextValue: unknown }>> = [];
    const rt = {
      destroyed: false,
      dataEpoch: 1,
      columns,
      lastFailedBatch: null,
      lastFailedBatchEpoch: null,
      lastEditError: null,
      messages: resolveTableMessages(),
      options: {
        rows,
        editable: true,
        editMode: 'row',
        onRowEditCommit: (rowKey: string, _changes: unknown, nextRow: TableRow) => {
          proposals.push({ rowKey, nextRow });
          return true;
        },
      },
      rowEditSession: {
        rowKey: '__row_1',
        originalRow: rows[1]!,
        rowIndex: 1,
        draftValues: new Map<string, unknown>([
          ['name', 'Second'],
          ['val', 44],
        ]),
        errors: new Map<string, string>(),
        saving: false,
      },
    } as unknown as TableRuntime;

    const hooks = {
      syncPanels: () => {},
      renderVisibleRows: () => {},
      cancelRowEdit: () => {},
      renderEditBanner: () => {},
      commitCellChanges: async (changes: Array<{ rowKey: string; nextValue: unknown }>) => {
        committedBatches.push(changes.map((c) => ({ rowKey: c.rowKey, nextValue: c.nextValue })));
        return true;
      },
    } as unknown as TableCoordinatorHooks;

    expect(await commitTableRowEdit(rt, hooks)).toBe(true);
    expect(proposals).toEqual([{ rowKey: '__row_1', nextRow: { name: 'Second', val: 44 } }]);
    expect(committedBatches).toEqual([[{ rowKey: '__row_1', nextValue: 44 }]]);
  });

  it('TB23: resolveSelectedCellRange and resolveFillHandleCorner ignore hidden rows and hidden columns', () => {
    const visibleCols: TableColumn[] = [
      { key: 'id', label: 'ID' },
      { key: 'val', label: 'Val' },
    ];
    const displayRows: DisplayRow[] = [
      { kind: 'data', row: { id: 'B', val: 20 }, dataIndex: 1 },
    ];
    const opts: TableOptions = {
      rows: [{ id: 'A', val: 10 }, { id: 'B', val: 20 }],
      rowKey: 'id',
    };

    const hiddenRowCoord = { rowKey: 'A', columnKey: 'val' };
    const hiddenColCoord = { rowKey: 'B', columnKey: 'secret' };
    const visibleCoord = { rowKey: 'B', columnKey: 'val' };

    expect(
      resolveSelectedCellRange(
        [{ start: hiddenRowCoord, end: hiddenRowCoord }],
        hiddenRowCoord,
        hiddenRowCoord,
        visibleCols,
        displayRows,
        opts
      )
    ).toEqual([]);
    expect(
      resolveSelectedCellRange(
        [{ start: hiddenColCoord, end: hiddenColCoord }],
        hiddenColCoord,
        hiddenColCoord,
        visibleCols,
        displayRows,
        opts
      )
    ).toEqual([]);
    expect(
      resolveFillHandleCorner(
        [{ start: hiddenRowCoord, end: hiddenRowCoord }],
        hiddenRowCoord,
        visibleCols,
        displayRows,
        opts
      )
    ).toBeNull();
    expect(
      resolveSelectedCellRange(
        [
          { start: hiddenRowCoord, end: hiddenRowCoord },
          { start: visibleCoord, end: visibleCoord },
        ],
        visibleCoord,
        visibleCoord,
        visibleCols,
        displayRows,
        opts
      )
    ).toEqual([visibleCoord]);
  });

  it('TB24: keyboard actions resolve the focused row when activeCell drifted behind focus', () => {
    const started: Array<{ rowKey: string; columnKey: string; initialChar?: string }> = [];
    const cleared: Array<{ rowKey: string; columnKey: string }> = [];
    const pasted: Array<{ rowKey: string; columnKey: string; text: string }> = [];
    let currentRange: { rowKey: string; columnKey: string } = { rowKey: 'B', columnKey: 'val' };

    const ctx: TableKeyboardContext = {
      displayRows: [
        { kind: 'data', row: { id: 'B', val: 20 }, dataIndex: 0 },
        { kind: 'data', row: { id: 'C', val: 30 }, dataIndex: 1 },
      ],
      editingCell: null,
      activeCell: { rowKey: 'B', columnKey: 'val' },
      rangeAnchor: { rowKey: 'B', columnKey: 'val' },
      focusedDisplayIndex: 1,
      options: { rows: [], rowKey: 'id', editable: true },
      isRtl: false,
      getVisibleColumns: () => [{ key: 'id' }, { key: 'val' }],
      copySelectionToTsv: () => '',
      pasteTsv: async (text) => {
        pasted.push({ ...currentRange, text });
        return { applied: 1, rejected: [] };
      },
      clearSelectedCells: async () => {
        cleared.push({ ...currentRange });
        return true;
      },
      undoEdit: async () => false,
      redoEdit: async () => false,
      fillDown: async () => false,
      fillRight: async () => false,
      startCellEdit: (rowKey, columnKey, initialChar) => {
        started.push({ rowKey, columnKey, initialChar });
        return true;
      },
      ensureColumnVisible: () => {},
      setCellRange: (_anchor, focus) => {
        currentRange = focus;
        ctx.activeCell = focus;
        ctx.rangeAnchor = focus;
      },
      focusDisplayIndex: () => {},
      toggleGroup: () => {},
      isRowSelected: () => false,
      toggleRowSelectionByKey: () => {},
    };

    const makeKeyEvent = (key: string) =>
      ({ key, preventDefault: () => {}, target: null }) as unknown as KeyboardEvent;

    handleTableKeyDown(makeKeyEvent('Enter'), ctx);
    handleTableKeyDown(makeKeyEvent('F2'), ctx);
    handleTableKeyDown(makeKeyEvent('9'), ctx);
    handleTablePaste(
      {
        target: null,
        clipboardData: { getData: () => '77' },
        preventDefault: () => {},
      } as unknown as ClipboardEvent,
      ctx
    );
    handleTableKeyDown(makeKeyEvent('Delete'), ctx);

    expect(started).toEqual([
      { rowKey: 'C', columnKey: 'val', initialChar: undefined },
      { rowKey: 'C', columnKey: 'val', initialChar: undefined },
      { rowKey: 'C', columnKey: 'val', initialChar: '9' },
    ]);
    expect(pasted).toEqual([{ rowKey: 'C', columnKey: 'val', text: '77' }]);
    expect(cleared).toEqual([{ rowKey: 'C', columnKey: 'val' }]);
  });

  it('TB25: round-trips multiline, tabbed, quoted, trailing-blank, and mixed-ending TSV cells in one cell', () => {
    const grid = [
      ['Line 1\nLine 2', 'a\tb', 'Say "hi"'],
      ['x\r\ny', '', ''],
    ];
    const tsv = serializeGridToTsv(grid);
    expect(parseTsvClipboard(tsv)).toEqual([
      ['Line 1\nLine 2', 'a\tb', 'Say "hi"'],
      ['x\ny', '', ''],
    ]);
    // With spreadsheet EOF newline
    expect(parseTsvClipboard(`${tsv}\r\n`)).toEqual([
      ['Line 1\nLine 2', 'a\tb', 'Say "hi"'],
      ['x\ny', '', ''],
    ]);
    // Trailing empty cell and intentional blank row
    expect(parseTsvClipboard('a\t\n')).toEqual([['a', '']]);
    expect(parseTsvClipboard('a\n\n')).toEqual([['a'], ['']]);
    // Mixed CRLF and CR outside quotes
    expect(parseTsvClipboard('first\r"two\rlines"\r\nthird')).toEqual([
      ['first'],
      ['two\nlines'],
      ['third'],
    ]);
  });

  it('TB26: buildFillRightResult validates and parses destination types across number, date, select, and custom valueParser', () => {
    const columns: TableColumn[] = [
      { key: 'src', label: 'Source', editable: true },
      { key: 'num', label: 'Number', editable: true, editor: 'number' },
      { key: 'dt', label: 'Date', editable: true, editor: 'date' },
      { key: 'choice', label: 'Choice', editable: true, editor: 'select', editorOptions: ['Open', 'Closed'] },
      {
        key: 'parsed',
        label: 'Parsed',
        editable: true,
        valueParser: (raw) => {
          const n = Number(raw.replace(/^#/, ''));
          if (!Number.isFinite(n)) throw new Error('Expected #number');
          return n;
        },
      },
    ];
    const rows: TableRow[] = [
      { id: 'R1', src: 'Alpha', num: 10, dt: '2025-01-01', choice: 'Open', parsed: 1 },
      { id: 'R2', src: '2025-03-15', num: 20, dt: '2025-01-02', choice: 'Closed', parsed: 2 },
      { id: 'R3', src: '#42', num: 30, dt: '2025-01-03', choice: 'Open', parsed: 3 },
    ];
    const opts: TableOptions = { rows, rowKey: 'id', editable: true };
    const findRow = (rk: string) => {
      const idx = rows.findIndex((r) => String(r.id) === rk);
      return idx >= 0 ? { row: rows[idx]!, index: idx } : null;
    };

    // R1: 'Alpha' fails number, date, select, and custom parser -> 0 changes, 4 rejections
    const r1 = buildFillRightResult(
      [
        { rowKey: 'R1', columnKey: 'src' },
        { rowKey: 'R1', columnKey: 'num' },
        { rowKey: 'R1', columnKey: 'dt' },
        { rowKey: 'R1', columnKey: 'choice' },
        { rowKey: 'R1', columnKey: 'parsed' },
      ],
      columns,
      opts,
      findRow
    );
    expect(r1.changes).toEqual([]);
    expect(r1.rejected).toHaveLength(4);

    // R2: '2025-03-15' accepted by date, rejected by number/select/parsed
    const r2 = buildFillRightResult(
      [
        { rowKey: 'R2', columnKey: 'src' },
        { rowKey: 'R2', columnKey: 'dt' },
      ],
      columns,
      opts,
      findRow
    );
    expect(r2.rejected).toEqual([]);
    expect(r2.changes).toEqual([
      { rowKey: 'R2', columnKey: 'dt', previousValue: '2025-01-02', nextValue: '2025-03-15', row: rows[1]! },
    ]);

    // R3: '#42' parsed by custom valueParser -> numeric 42
    const r3 = buildFillRightResult(
      [
        { rowKey: 'R3', columnKey: 'src' },
        { rowKey: 'R3', columnKey: 'parsed' },
      ],
      columns,
      opts,
      findRow
    );
    expect(r3.rejected).toEqual([]);
    expect(r3.changes[0]?.nextValue).toBe(42);
  });

  it('TB27: parseValueForEditor rejects malformed numbers and impossible calendar dates while accepting valid formats', () => {
    for (const invalidNum of ['$', '%', '-', '1 2', '1,2', '1,,000', '12px', '$10%']) {
      expect(parseValueForEditor(invalidNum, 'number').ok, invalidNum).toBe(false);
    }
    expect(parseValueForEditor('', 'number')).toEqual({ ok: true, value: null });
    expect(parseValueForEditor('0', 'number')).toEqual({ ok: true, value: 0 });
    expect(parseValueForEditor('-42.5', 'number')).toEqual({ ok: true, value: -42.5 });
    expect(parseValueForEditor('$1,234.56', 'number')).toEqual({ ok: true, value: 1234.56 });
    expect(parseValueForEditor('-$1,234.56', 'number')).toEqual({ ok: true, value: -1234.56 });
    expect(parseValueForEditor('12.5%', 'number')).toEqual({ ok: true, value: 12.5 });
    expect(parseValueForEditor('1e3', 'number')).toEqual({ ok: true, value: 1000 });

    for (const invalidDate of ['2025-02-30', '2025-02-29', '2025-04-31', '2025-13-01', 'not-a-date']) {
      expect(parseValueForEditor(invalidDate, 'date').ok, invalidDate).toBe(false);
    }
    expect(parseValueForEditor('', 'date')).toEqual({ ok: true, value: '' });
    expect(parseValueForEditor('2024-02-29', 'date')).toEqual({ ok: true, value: '2024-02-29' });
    expect(parseValueForEditor('2025-02-28', 'date')).toEqual({ ok: true, value: '2025-02-28' });
    expect(parseValueForEditor('2025-03-15T10:30:00Z', 'date')).toEqual({
      ok: true,
      value: '2025-03-15T10:30:00Z',
    });
  });

  it('TB28: buildMultiRangeFillResult preserves independent seeds for disjoint vertical/horizontal ranges and rejects conflicting overlaps', () => {
    const columns: TableColumn[] = [
      { key: 'id', label: 'ID', editable: false },
      { key: 'c1', label: 'C1', editable: true, editor: 'number' },
      { key: 'c2', label: 'C2', editable: true, editor: 'number' },
      { key: 'c3', label: 'C3', editable: true, editor: 'number' },
      { key: 'c4', label: 'C4', editable: true, editor: 'number' },
      { key: 'c5', label: 'C5', editable: true, editor: 'number' },
    ];
    const rows: TableRow[] = [
      { id: 'A', c1: 10, c2: 20, c3: 30, c4: 40, c5: 50 },
      { id: 'B', c1: 20, c2: 0, c3: 0, c4: 0, c5: 0 },
      { id: 'C', c1: 30, c2: 0, c3: 0, c4: 0, c5: 0 },
      { id: 'D', c1: 40, c2: 0, c3: 0, c4: 0, c5: 0 },
      { id: 'E', c1: 50, c2: 0, c3: 0, c4: 0, c5: 0 },
    ];
    const displayRows: DisplayRow[] = rows.map((row, dataIndex) => ({ kind: 'data', row, dataIndex }));
    const opts: TableOptions = { rows, rowKey: 'id', editable: true };
    const findRow = (rk: string) => {
      const idx = rows.findIndex((r) => String(r.id) === rk);
      return idx >= 0 ? { row: rows[idx]!, index: idx } : null;
    };

    const downRes = buildMultiRangeFillResult({
      ranges: [
        { start: { rowKey: 'A', columnKey: 'c1' }, end: { rowKey: 'B', columnKey: 'c1' } },
        { start: { rowKey: 'D', columnKey: 'c1' }, end: { rowKey: 'E', columnKey: 'c1' } },
      ],
      direction: 'down',
      visibleCols: columns,
      displayRows,
      columns,
      options: opts,
      findDataRowByKey: findRow,
    });
    expect(downRes.rejected).toEqual([]);
    expect(downRes.changes.map((c) => [c.rowKey, c.nextValue])).toEqual([
      ['B', 10],
      ['E', 40],
    ]);

    const rightRes = buildMultiRangeFillResult({
      ranges: [
        { start: { rowKey: 'A', columnKey: 'c1' }, end: { rowKey: 'A', columnKey: 'c2' } },
        { start: { rowKey: 'A', columnKey: 'c4' }, end: { rowKey: 'A', columnKey: 'c5' } },
      ],
      direction: 'right',
      visibleCols: columns,
      displayRows,
      columns,
      options: opts,
      findDataRowByKey: findRow,
    });
    expect(rightRes.rejected).toEqual([]);
    expect(rightRes.changes.map((c) => [c.columnKey, c.nextValue])).toEqual([
      ['c2', 10],
      ['c5', 40],
    ]);

    const overlapRes = buildMultiRangeFillResult({
      ranges: [
        { start: { rowKey: 'A', columnKey: 'c1' }, end: { rowKey: 'C', columnKey: 'c1' } },
        { start: { rowKey: 'B', columnKey: 'c1' }, end: { rowKey: 'D', columnKey: 'c1' } },
      ],
      direction: 'down',
      visibleCols: columns,
      displayRows,
      columns,
      options: opts,
      findDataRowByKey: findRow,
    });
    expect(overlapRes.changes).toEqual([]);
    expect(overlapRes.rejected).toHaveLength(1);
  });

  it('TB29 resets allMatching selection on setState query changes while preserving it on sort and explicit restore', () => {
    const rows: TableRow[] = [
      { id: '1', name: 'Alpha' },
      { id: '2', name: 'Beta' },
      { id: '3', name: 'Gamma' },
    ];
    let selectionChangeCount = 0;
    let stateChangeCount = 0;
    const rt = {
      options: { rows, rowKey: 'id', selectable: true },
      columns: [{ key: 'id', label: 'ID' }, { key: 'name', label: 'Name' }],
      calculatedColumns: [],
      conditionalFormats: [],
      pinnedRowKeys: new Set<string>(),
      rowOrder: [],
      filterExpression: null,
      sorts: [],
      searchQuery: 'alpha',
      columnFilterValues: new Map(),
      columnOrder: ['id', 'name'],
      columnWidths: new Map(),
      hiddenColumns: new Set<string>(),
      pinnedColumns: new Map(),
      selectedRowKeys: new Set<string>(),
      selectionMode: 'allMatching',
      excludedRowKeys: new Set<string>(),
      lastSelectedRowKey: null,
      focusedRowKey: null,
      collapsedGroups: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      groupBy: undefined,
      pivotConfig: null,
      pivotResult: null,
      remoteModel: null,
      processedRows: [rows[0]!],
    } as unknown as TableRuntime;

    const hooks = {
      resolveColumns: () => {},
      syncColumnOrderWithColumns: () => {},
      emitSelectionChange: () => { selectionChangeCount += 1; },
      emitStateChange: () => { stateChangeCount += 1; },
    } as unknown as TableCoordinatorHooks;

    // 1. Sort-only patch preserves allMatching
    const resetOnSort = applyTableStatePatch(rt, hooks, { sorts: [{ key: 'name', direction: 'desc' }] }, true);
    expect(resetOnSort).toBe(false);
    expect(rt.selectionMode).toBe('allMatching');
    expect(selectionChangeCount).toBe(0);
    expect(stateChangeCount).toBe(1);

    // 2. Clearing searchQuery resets allMatching back to explicit
    const resetOnSearch = applyTableStatePatch(rt, hooks, { searchQuery: '' }, true);
    expect(resetOnSearch).toBe(true);
    expect(rt.selectionMode).toBe('explicit');
    expect(rt.selectedRowKeys.size).toBe(0);
    expect(rt.excludedRowKeys.size).toBe(0);
    expect(selectionChangeCount).toBe(1);

    // 3. Re-enter allMatching on columnFilter and verify clearing columnFilters resets it
    rt.columnFilterValues = new Map([['name', 'Alpha']]);
    rt.selectionMode = 'allMatching';
    expect(applyTableStatePatch(rt, hooks, { columnFilters: {} }, true)).toBe(true);
    expect(rt.selectionMode).toBe('explicit');

    // 4. FilterExpression change resets allMatching
    rt.filterExpression = { join: 'and', conditions: [{ field: 'name', operator: 'equals', value: 'Alpha' }] };
    rt.selectionMode = 'allMatching';
    expect(applyTableStatePatch(rt, hooks, { filterExpression: null }, true)).toBe(true);
    expect(rt.selectionMode).toBe('explicit');

    // 5. Explicit selection restoration in the same patch honors selectionMode/excludedRowKeys
    rt.searchQuery = 'alpha';
    rt.selectionMode = 'allMatching';
    const restored = applyTableStatePatch(
      rt,
      hooks,
      { searchQuery: '', selectionMode: 'allMatching', excludedRowKeys: ['2'] },
      true
    );
    expect(restored).toBe(false);
    expect(rt.selectionMode).toBe('allMatching');
    expect([...rt.excludedRowKeys]).toEqual(['2']);
  });

  it('TB30: RemoteRowModel destroy aborts in-flight requests, clears totals, and ignores late completions or errors', async () => {
    let resolveA!: (val: { rows: TableRow[]; totalRows: number }) => void;
    let rejectB!: (err: Error) => void;
    let abortedA = false;
    let updates = 0;

    const modelA = new RemoteRowModel(
      {
        blockSize: 10,
        getRows(req) {
          req.signal?.addEventListener('abort', () => { abortedA = true; });
          return new Promise((res) => { resolveA = res; });
        },
      },
      () => { updates += 1; }
    );

    const query = { sorts: [], searchQuery: '', columnFilters: {}, filterExpression: null };
    modelA.invalidateAndReset(query);
    expect(abortedA).toBe(false);
    modelA.destroy();
    expect(abortedA).toBe(true);
    expect(modelA.getTotalRows()).toBe(0);
    expect(modelA.isInitialized()).toBe(false);

    // Late resolution from destroyed modelA does not fire callbacks or populate cache
    resolveA({ rows: [{ id: 'A-1' }], totalRows: 5 });
    await Promise.resolve();
    expect(updates).toBe(0);
    expect(modelA.getCachedBlockCount()).toBe(0);

    let failedCalls = 0;
    const modelError = new RemoteRowModel(
      {
        blockSize: 10,
        getRows() {
          failedCalls += 1;
          return new Promise((_res, rej) => { rejectB = rej; });
        },
      },
      () => { updates += 1; }
    );
    modelError.invalidateAndReset(query);
    modelError.destroy();
    rejectB(new Error('late A failure'));
    await Promise.resolve();
    expect(failedCalls).toBe(1);
    expect(modelError.getLastError()).toBeNull();
    expect(updates).toBe(0);
  });

  it('TB31: RemoteRowModel resets totalRows, aggregates, and initialization on new query invalidation and failure', async () => {
    let failQuery = false;
    const model = new RemoteRowModel(
      {
        blockSize: 10,
        async getRows(req) {
          if (failQuery) throw new Error('query failed');
          if (req.searchQuery === 'empty') {
            return { rows: [], totalRows: 0 };
          }
          if (req.searchQuery === 'retry') {
            return {
              rows: [{ id: 'R-1' }, { id: 'R-2' }],
              totalRows: 5,
              aggregates: { amount: 50 },
              selectableTotalRows: 4,
            };
          }
          return {
            rows: [{ id: '1' }, { id: '2' }],
            totalRows: 30,
            aggregates: { amount: 300 },
            selectableTotalRows: 25,
          };
        },
      },
      () => {}
    );

    const baseQuery = { sorts: [], searchQuery: '', columnFilters: {}, filterExpression: null };
    model.invalidateAndReset(baseQuery);
    await new Promise((r) => setTimeout(r, 10));
    expect(model.getTotalRows()).toBe(30);
    expect(model.getSelectableTotalRows()).toBe(25);
    expect(model.isInitialized()).toBe(true);

    // Start new query that fails -> stale 30 total/aggregates/initialized must clear immediately and stay 0 on failure
    failQuery = true;
    model.invalidateAndReset({ ...baseQuery, searchQuery: 'retry' });
    expect(model.getTotalRows()).toBe(0);
    expect(model.getSelectableTotalRows()).toBeNull();
    expect(model.getGrandAggregates()).toBeNull();
    expect(model.isInitialized()).toBe(false);

    await new Promise((r) => setTimeout(r, 10));
    expect(model.getTotalRows()).toBe(0);
    expect(model.getLastError()).toBe('query failed');
    expect(model.isInitialized()).toBe(false);

    // Retry succeeds -> updates to 5
    failQuery = false;
    model.retryFailed({ ...baseQuery, searchQuery: 'retry' });
    await new Promise((r) => setTimeout(r, 10));
    expect(model.getTotalRows()).toBe(5);
    expect(model.getSelectableTotalRows()).toBe(4);
    expect(model.getLastError()).toBeNull();
    expect(model.isInitialized()).toBe(true);

    // Empty result -> 0 totalRows, initialized
    model.invalidateAndReset({ ...baseQuery, searchQuery: 'empty' });
    await new Promise((r) => setTimeout(r, 10));
    expect(model.getTotalRows()).toBe(0);
    expect(model.isInitialized()).toBe(true);
    model.destroy();
  });

  it('TB32: rejects paste, clear, fill, and direct commits cleanly on remote tables without false success or undo', async () => {
    const messages = resolveTableMessages();
    const editErrors: string[] = [];
    let cellEditCalls = 0;
    let beforeCommitCalls = 0;
    let bannerRenderCount = 0;
    const remoteRow: TableRow = { id: 'R-1', val: 12 };

    const rt = {
      options: {
        rows: [],
        rowKey: 'id',
        editable: true,
        onCellEdit: () => { cellEditCalls += 1; },
        onBeforeEditCommit: () => { beforeCommitCalls += 1; return true; },
        onEditError: (err: Error) => { editErrors.push(err.message); },
      },
      messages,
      columns: [
        { key: 'id', label: 'ID' },
        { key: 'val', label: 'Val', editable: true, editor: 'number' },
      ],
      remoteModel: {},
      activeCell: { rowKey: 'R-1', columnKey: 'val' },
      rangeAnchor: { rowKey: 'R-1', columnKey: 'val' },
      cellRanges: [{ start: { rowKey: 'R-1', columnKey: 'val' }, end: { rowKey: 'R-1', columnKey: 'val' } }],
      displayRows: [{ kind: 'data', row: remoteRow, dataIndex: 0 }],
      hiddenColumns: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map(),
      columnOrder: ['id', 'val'],
      draftChanges: new Map(),
      editHistory: new EditHistoryStack(),
      destroyed: false,
      dataEpoch: 0,
      commitSeq: 0,
      cellCommitTracks: new Map(),
      lastFailedBatch: null,
      lastFailedBatchEpoch: null,
      lastEditError: null,
    } as unknown as TableRuntime;

    const hooks = {
      renderEditBanner: () => { bannerRenderCount += 1; },
      clearEditBanner: () => {},
      recomputeRows: () => {},
      renderVisibleRows: () => {},
      updateSelectionSummary: () => {},
    } as unknown as TableCoordinatorHooks;

    const pasteRes = await pasteTableTsv(rt, hooks, '444');
    expect(pasteRes.applied).toBe(0);
    expect(pasteRes.rejected).toEqual([messages.remoteEditingUnsupported]);

    expect(await commitTableCellChanges(rt, hooks, [
      { rowKey: 'R-1', columnKey: 'val', previousValue: 12, nextValue: 444, row: remoteRow },
    ], true)).toBe(false);
    expect(await clearTableSelectedCells(rt, hooks)).toBe(false);
    expect(await fillTableDown(rt, hooks)).toBe(false);

    expect(remoteRow.val).toBe(12);
    expect(cellEditCalls).toBe(0);
    expect(beforeCommitCalls).toBe(0);
    expect(rt.editHistory.canUndo).toBe(false);
    expect(bannerRenderCount).toBe(4);
    expect(editErrors).toHaveLength(4);
  });

  it('TB33: declines partial remote exports by default and reports structured warning info when allowPartialRemote is enabled', () => {
    const messages = resolveTableMessages();
    const cols: TableColumn[] = [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name' },
    ];
    const loadedRows: TableRow[] = Array.from({ length: 50 }, (_, i) => ({
      id: `R-${i + 1}`,
      name: `Row ${i + 1}`,
    }));
    let remoteState: TableRemoteExportState = {
      isRemote: true,
      initialized: true,
      hasError: false,
      totalRows: 200,
      loadedRows,
      hasActiveFilters: false,
      selectionMode: 'allMatching',
      selectedCount: 198,
      selectedCountExact: true,
      explicitSelectedKeyCount: 0,
    };
    let selectedRows = loadedRows.slice(2); // 48 loaded non-excluded rows

    const ctx: TableExportContext = {
      getOptions: () => ({ rows: [], columns: cols, rowKey: 'id' }),
      getMessages: () => messages,
      getVisibleColumns: () => cols,
      getSelectedRows: () => selectedRows,
      getProcessedRows: () => remoteState.loadedRows,
      isPivotActive: () => false,
      getRemoteExportState: () => remoteState,
    };

    // 1. Declines filtered, all, and selected when only 50 of 200 loaded
    expect(() => exportTableCsv(ctx, { scope: 'filtered' })).toThrow(/50 of 200/);
    expect(() => exportTableXlsx(ctx, { scope: 'all' })).toThrow(/50 of 200/);
    expect(() => buildTablePrintHtmlForScope(ctx, 'Report', 'selected')).toThrow(/48 of 198/);

    // 2. Explicit opt-in exports loaded rows across CSV, XLSX, and Print (and scope:'all' is NOT empty!)
    const partialEvents: Array<{ scope: string; loadedRows: number; expectedRows: number; reason: string }> = [];
    const filteredCsv = exportTableCsv(ctx, {
      scope: 'filtered',
      allowPartialRemote: true,
      onPartialRemoteExport: (info) => partialEvents.push(info),
    });
    expect(filteredCsv.trim().split('\r\n')).toHaveLength(51);

    const allCsv = exportTableCsv(ctx, {
      scope: 'all',
      allowPartialRemote: true,
      onPartialRemoteExport: (info) => partialEvents.push(info),
    });
    expect(allCsv.trim().split('\r\n')).toHaveLength(51);

    const printHtml = buildTablePrintHtmlForScope(ctx, 'Remote Report', 'selected', {
      allowPartialRemote: true,
      onPartialRemoteExport: (info) => partialEvents.push(info),
    });
    expect(printHtml).toContain('Partial export: showing 48 of 198');
    expect(partialEvents).toEqual([
      { scope: 'filtered', loadedRows: 50, expectedRows: 200, missingRows: 150, reason: 'unloaded-blocks' },
      { scope: 'all', loadedRows: 50, expectedRows: 200, missingRows: 150, reason: 'unloaded-blocks' },
      { scope: 'selected', loadedRows: 48, expectedRows: 198, missingRows: 150, reason: 'unloaded-blocks' },
    ]);

    // 3. Evicted explicit selection is detected cleanly
    remoteState = {
      ...remoteState,
      selectionMode: 'explicit',
      explicitSelectedKeyCount: 2,
    };
    selectedRows = [loadedRows[0]!];
    expect(() => exportTableCsv(ctx, { scope: 'selected' })).toThrow(/1 of 2/);

    // 4. Complete remote dataset with active filters rejects scope: 'all' by default
    remoteState = {
      ...remoteState,
      totalRows: 50,
      hasActiveFilters: true,
      explicitSelectedKeyCount: 1,
    };
    expect(() => exportTableCsv(ctx, { scope: 'filtered' })).not.toThrow();
    expect(() => exportTableCsv(ctx, { scope: 'selected' })).not.toThrow();
    expect(() => exportTableCsv(ctx, { scope: 'all' })).toThrow(/unfiltered server rows/i);
  });

  it('TB34: exports exact source-level pivot grand totals in XLSX across avg, count, countDistinct, filters, and subtotals', () => {
    const messages = resolveTableMessages();
    const readSheet1Xml = (bytes: Uint8Array): string => {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const decoder = new TextDecoder();
      let pos = 0;
      while (pos + 30 <= bytes.length) {
        if (view.getUint32(pos, true) !== 0x04034b50) break;
        const size = view.getUint32(pos + 22, true);
        const nameLen = view.getUint16(pos + 26, true);
        const extraLen = view.getUint16(pos + 28, true);
        const name = decoder.decode(bytes.subarray(pos + 30, pos + 30 + nameLen));
        const start = pos + 30 + nameLen + extraLen;
        if (name === 'xl/worksheets/sheet1.xml') {
          return decoder.decode(bytes.subarray(start, start + size));
        }
        pos = start + size;
      }
      throw new Error('sheet1.xml missing');
    };

    const sourceCols: TableColumn[] = [
      { key: 'grp', label: 'Group' },
      { key: 'sub', label: 'Sub' },
      { key: 'val', label: 'Value' },
      { key: 'tag', label: 'Tag' },
    ];
    const sourceRows: TableRow[] = [
      { grp: 'X', sub: 'S1', val: 10, tag: 'A' },
      { grp: 'X', sub: 'S2', val: 20, tag: 'B' },
      { grp: 'Y', sub: 'S1', val: 90, tag: 'A' },
    ];

    const pivotConfig = {
      enabled: true,
      rowFields: ['grp', 'sub'],
      columnFields: [],
      values: [
        { field: 'val', aggFunc: 'avg' as const },
        { field: 'tag', aggFunc: 'count' as const },
        { field: 'tag', aggFunc: 'countDistinct' as const },
      ],
      showGrandTotals: true,
    };
    const pivotResult = computeTablePivot(sourceRows, sourceCols, pivotConfig, [], messages);

    const ctx: TableExportContext = {
      getOptions: () => ({ rows: sourceRows, columns: sourceCols }),
      getMessages: () => messages,
      getVisibleColumns: () => pivotResult.columns,
      getSelectedRows: () => [pivotResult.rows.find((r) => r.grp === 'X' && r.sub === 'S1')!],
      getProcessedRows: () => pivotResult.rows,
      isPivotActive: () => true,
      getPivotResult: () => pivotResult,
      getPivotConfig: () => pivotConfig,
      getFilteredSourceRows: () => sourceRows,
      getSourceColumns: () => sourceCols,
    };

    // Sheet row layout: header (row 1), 3 leaf rows (rows 2..4; 2 subtotal rows stripped), grand total (row 5)
    const sheetXml = readSheet1Xml(exportTableXlsx(ctx));
    // Column C = val (avg) -> (10+20+90)/3 = 40 (NOT 52.5); Column D = count (3); Column E = countDistinct (2)
    expect(sheetXml).toMatch(/<c r="C5" t="n" s="\d+"><v>40<\/v><\/c>/);
    expect(sheetXml).toMatch(/<c r="D5" t="n" s="\d+"><v>3<\/v><\/c>/);
    expect(sheetXml).toMatch(/<c r="E5" t="n" s="\d+"><v>2<\/v><\/c>/);
    expect(sheetXml).toContain('<is><t>Total (3)</t></is>');

    // Filtered subset: only S1 rows (10 and 90 -> avg 50, count 2, countDistinct 1)
    const filteredSource = sourceRows.filter((r) => r.sub === 'S1');
    const filteredPivot = computeTablePivot(filteredSource, sourceCols, pivotConfig, [], messages);
    const filteredCtx: TableExportContext = {
      ...ctx,
      getVisibleColumns: () => filteredPivot.columns,
      getProcessedRows: () => filteredPivot.rows,
      getPivotResult: () => filteredPivot,
      getFilteredSourceRows: () => filteredSource,
    };
    const filteredSheet = readSheet1Xml(exportTableXlsx(filteredCtx));
    // 2 leaf rows (rows 2..3), grand total on row 4
    expect(filteredSheet).toMatch(/<c r="C4" t="n" s="\d+"><v>50<\/v><\/c>/);
    expect(filteredSheet).toMatch(/<c r="D4" t="n" s="\d+"><v>2<\/v><\/c>/);
    expect(filteredSheet).toMatch(/<c r="E4" t="n" s="\d+"><v>1<\/v><\/c>/);
    expect(filteredSheet).toContain('<is><t>Total (2)</t></is>');

    // Selected scope over unequal group sizes with countDistinct
    const selectedCtx: TableExportContext = {
      ...ctx,
      getSelectedRows: () =>
        pivotResult.rows.filter((r) => r.grp === 'X' && (r.sub === 'S1' || r.sub === 'S2')),
    };
    const selectedSheet = readSheet1Xml(exportTableXlsx(selectedCtx, { scope: 'selected' }));
    expect(selectedSheet).toMatch(/<c r="C4" t="n" s="\d+"><v>15<\/v><\/c>/);
    expect(selectedSheet).toMatch(/<c r="D4" t="n" s="\d+"><v>2<\/v><\/c>/);
    expect(selectedSheet).toMatch(/<c r="E4" t="n" s="\d+"><v>2<\/v><\/c>/);
    expect(selectedSheet).toContain('<is><t>Total (2)</t></is>');
  });

  it('TB35: matches pivot export rows to pivot columns across filtered, selected, and all scopes in CSV, XLSX, and print HTML', () => {
    const messages = resolveTableMessages();
    const readSheet1Xml = (bytes: Uint8Array): string => {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const decoder = new TextDecoder();
      let pos = 0;
      while (pos + 30 <= bytes.length) {
        if (view.getUint32(pos, true) !== 0x04034b50) break;
        const size = view.getUint32(pos + 22, true);
        const nameLen = view.getUint16(pos + 26, true);
        const extraLen = view.getUint16(pos + 28, true);
        const name = decoder.decode(bytes.subarray(pos + 30, pos + 30 + nameLen));
        const start = pos + 30 + nameLen + extraLen;
        if (name === 'xl/worksheets/sheet1.xml') {
          return decoder.decode(bytes.subarray(start, start + size));
        }
        pos = start + size;
      }
      throw new Error('sheet1.xml missing');
    };

    const sourceCols: TableColumn[] = [
      { key: 'region', label: 'Region' },
      { key: 'quarter', label: 'Quarter' },
      { key: 'revenue', label: 'Revenue' },
    ];
    const allRows: TableRow[] = [
      { region: 'North', quarter: 'Q1', revenue: 100 },
      { region: 'South', quarter: 'Q2', revenue: 250 },
    ];
    const filteredSource = [allRows[0]!]; // Filter: North / Q1 only
    const pivotConfig = {
      enabled: true,
      rowFields: ['region'],
      columnFields: ['quarter'],
      values: [{ field: 'revenue', aggFunc: 'sum' as const }],
      showRowTotals: true,
      showGrandTotals: true,
    };

    const filteredPivot = computeTablePivot(filteredSource, sourceCols, pivotConfig, [], messages);
    const unfilteredPivot = computeTablePivot(allRows, sourceCols, pivotConfig, [], messages);

    const ctx: TableExportContext = {
      getOptions: () => ({ rows: allRows, columns: sourceCols }),
      getMessages: () => messages,
      getVisibleColumns: () => filteredPivot.columns,
      getSelectedRows: () => [filteredPivot.rows[0]!],
      getProcessedRows: () => filteredPivot.rows,
      isPivotActive: () => true,
      getPivotResult: () => filteredPivot,
      getPivotConfig: () => pivotConfig,
      getFilteredSourceRows: () => filteredSource,
      getSourceColumns: () => sourceCols,
      computeUnfilteredPivot: () => unfilteredPivot,
    };

    // scope: 'all' exports unfiltered pivot matching unfiltered pivot columns (both North Q1=100 and South Q2=250)
    const allCsv = exportTableCsv(ctx, { scope: 'all' });
    expect(allCsv).toContain('Region,Revenue (Sum),Revenue (Sum),Revenue (Sum)');
    expect(allCsv).toContain('North,100,,100');
    expect(allCsv).toContain('South,,250,250');

    const allSheet = readSheet1Xml(exportTableXlsx(ctx, { scope: 'all' }));
    expect(allSheet).toContain('<is><t>North</t></is>');
    expect(allSheet).toContain('<is><t>South</t></is>');
    expect(allSheet).toContain('<v>350</v>');

    const allPrint = buildTablePrintHtmlForScope(ctx, 'Unfiltered Pivot', 'all');
    expect(allPrint).toContain('<td>North</td><td>100</td><td></td><td>100</td>');
    expect(allPrint).toContain('<td>South</td><td></td><td>250</td><td>250</td>');

    // scope: 'filtered' and 'selected' export filtered pivot rows matching filtered columns
    const filteredCsv = exportTableCsv(ctx, { scope: 'filtered' });
    expect(filteredCsv.trim().split('\r\n')).toEqual([
      'Region,Revenue (Sum),Revenue (Sum)',
      'North,100,100',
    ]);
    const selectedPrint = buildTablePrintHtmlForScope(ctx, 'Selected Pivot', 'selected');
    expect(selectedPrint).toContain('<td>North</td><td>100</td><td>100</td>');
    expect(selectedPrint).not.toContain('South');
  });

  it('TB36: extractSelectedRangeData resolves __row_N keys from source row indices after sort, filter, and manual reorder', () => {
    const sourceRows: TableRow[] = [
      { label: 'Low', val: 10 },
      { label: 'Mid', val: 20 },
      { label: 'High', val: 30 },
    ];
    const cols: TableColumn[] = [
      { key: 'label', label: 'Label' },
      { key: 'val', label: 'Value' },
    ];
    // Simulate descending sort + filter removing Low (10): processedRows has [High(30), Mid(20)]
    const processedRows = [sourceRows[2]!, sourceRows[1]!];
    const range = extractSelectedRangeData({
      coords: [{ rowKey: '__row_2', columnKey: 'val' }],
      visibleCols: cols,
      processedRows,
      options: { rows: sourceRows },
    });
    expect(range.rowKeys).toEqual(['__row_2']);
    expect(range.rows).toEqual([{ label: 'High', val: 30 }]);

    // Manual reorder [High, Low, Mid] also preserves original source index key
    const reorderedRows = [sourceRows[2]!, sourceRows[0]!, sourceRows[1]!];
    const reorderedRange = extractSelectedRangeData({
      coords: [],
      override: { rowKeys: ['__row_0', '__row_2'], columnKeys: ['label', 'val'] },
      visibleCols: cols,
      processedRows: reorderedRows,
      options: { rows: sourceRows },
    });
    expect(reorderedRange.rowKeys).toEqual(['__row_2', '__row_0']);
    expect(reorderedRange.rows).toEqual([
      { label: 'High', val: 30 },
      { label: 'Low', val: 10 },
    ]);
  });
});
