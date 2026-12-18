import { describe, expect, it, vi } from 'vitest';
import { AsyncTransactionBatcher } from '../src/async-transactions.js';
import { EditHistoryStack } from '../src/edit-engine.js';
import { resolveTableMessages } from '../src/messages.js';
import { makeTableCellKey } from '../src/row-model.js';
import { commitDraftChanges, stageDraftCellChange } from '../src/table-drafts.js';
import { executeTableCellCommitBatch } from '../src/table-edit-commits.js';
import {
  applyTableTransaction,
  resetTableEditStateForDatasetReplacement,
} from '../src/table-editing-coordinator.js';
import type { TableCoordinatorHooks, TableRuntime } from '../src/table-runtime.js';
import type { TableCellChange, TableColumn, TableOptions, TableRow } from '../src/types.js';

interface HostOrderFixture {
  rows: TableRow[];
  saveLog: TableCellChange[][];
}

function createOrderFixture(): HostOrderFixture {
  return {
    rows: [
      { id: 'ORD-1', account: 'Northstar', amount: 1200 },
      { id: 'ORD-2', account: 'Harbor', amount: 850 },
    ],
    saveLog: [],
  };
}

function createHarnessRuntime(fixture: HostOrderFixture, extra: Partial<TableOptions> = {}) {
  const columns: TableColumn[] = [
    { key: 'id', label: 'ID', width: 90 },
    { key: 'account', label: 'Account', width: 140, editable: true },
    { key: 'amount', label: 'Amount', width: 120, editor: 'number', editable: true },
  ];
  const messages = resolveTableMessages();
  const editHistory = new EditHistoryStack();

  let options: TableOptions = {
    rows: fixture.rows,
    rowKey: 'id',
    editable: true,
    columns,
    onBeforeEditCommit: async (changes) => {
      for (const ch of changes) {
        if (ch.columnKey === 'amount' && Number(ch.nextValue) < 0) {
          throw new Error('Negative amounts are not allowed.');
        }
      }
      return true;
    },
    onCellEdit: (changes) => {
      fixture.saveLog.push(changes);
      const map = new Map(changes.map((c) => [`${c.rowKey}:${c.columnKey}`, c.nextValue]));
      fixture.rows = fixture.rows.map((r) =>
        map.has(`${r.id}:amount`) ? { ...r, amount: map.get(`${r.id}:amount`) } : r
      );
    },
    ...extra,
  };

  const rt = {
    options,
    messages,
    columns,
    baseColumns: columns,
    calculatedColumns: [],
    conditionalFormats: [],
    conditionalFormatCtx: null,
    columnOrder: columns.map((c) => c.key),
    columnWidths: new Map(),
    computedFlexWidths: new Map(),
    columnMaxValues: new Map(),
    hiddenColumns: new Set<string>(),
    collapsedColumnGroups: new Set<string>(),
    pinnedRowKeys: new Set<string>(),
    rowOrder: [] as string[],
    pinnedColumns: new Map(),
    columnFilterValues: new Map(),
    selectedRowKeys: new Set<string>(),
    selectionMode: 'explicit',
    excludedRowKeys: new Set<string>(),
    lastSelectedRowKey: null,
    focusedRowKey: null,
    focusedDisplayIndex: -1,
    activeCell: null,
    rangeAnchor: null,
    cellRanges: [],
    editingCell: null,
    editingInitialChar: undefined,
    activeEditorSession: null,
    rowEditSession: null,
    editHistory,
    draftChanges: new Map(),
    draftRevisions: new Map(),
    draftRevisionSeq: 0,
    draftSaveSeq: 0,
    activeDraftSaveId: null,
    lastDraftStatusText: null,
    savingDrafts: false,
    lastFailedBatch: null,
    lastFailedBatchEpoch: null,
    lastEditError: null,
    activeCellCleanups: [],
    sorts: [],
    searchQuery: '',
    filterExpression: null,
    groupBy: undefined,
    processedRows: [...fixture.rows],
    displayRows: fixture.rows.map((row, dataIndex) => ({ kind: 'data' as const, row, dataIndex })),
    collapsedGroups: new Set<string>(),
    expandedGroups: new Set<string>(),
    expandedDetailKeys: new Set<string>(),
    flashedCells: new Map(),
    flashTimer: null,
    asyncBatcher: new AsyncTransactionBatcher(() => 20, async () => ({ added: 0, updated: 0, removed: 0 })),
    destroyed: false,
    dataEpoch: 1,
    commitSeq: 0,
    currentPage: 0,
    pageSize: 25,
    remoteModel: null,
    cellCommitTracks: new Map(),
    fillDragCleanup: null,
    rowActionButtons: [],
  } as unknown as TableRuntime;

  const hooks = {
    resolveColumns: () => {},
    syncColumnOrderWithColumns: () => {},
    recomputeRows: () => {
      rt.processedRows = [...rt.options.rows];
      rt.displayRows = rt.processedRows.map((row, dataIndex) => ({ kind: 'data' as const, row, dataIndex }));
    },
    rebuildDisplayRows: () => {},
    rebuildRowLayout: () => {},
    renderHeader: () => {},
    renderVisibleRows: () => {},
    renderTotalsRow: () => {},
    renderPagination: () => {},
    renderEditBanner: () => {},
    clearEditBanner: () => {
      rt.lastEditError = null;
    },
    renderDraftBar: () => {},
    renderPinnedRecords: () => {},
    syncPanels: () => {},
    emitStateChange: () => {},
    emitSelectionChange: () => {},
    emitFilterChange: () => {},
    updateSelectionSummary: () => {},
    updateRowActionButtons: () => {},
  } as unknown as TableCoordinatorHooks;

  return {
    rt,
    hooks,
    commit: (changes: TableCellChange[]) =>
      executeTableCellCommitBatch(changes, true, {
        getOptions: () => rt.options,
        setOptions: (next) => {
          rt.options = next;
        },
        getColumns: () => rt.columns,
        getMessages: () => rt.messages,
        hasRemoteModel: () => Boolean(rt.remoteModel),
        isDestroyed: () => rt.destroyed,
        getDataEpoch: () => rt.dataEpoch,
        nextCommitSeq: () => ++rt.commitSeq,
        getCellCommitTracks: () => rt.cellCommitTracks,
        getEditHistory: () => rt.editHistory,
        clearEditingCell: () => {
          rt.editingCell = null;
          rt.editingInitialChar = undefined;
        },
        clearEditBanner: hooks.clearEditBanner,
        setLastFailedEdit: (batch, msg) => {
          rt.lastFailedBatch = batch;
          rt.lastFailedBatchEpoch = batch ? rt.dataEpoch : null;
          rt.lastEditError = msg;
        },
        findDataRowByKey: (rk) => {
          const idx = rt.options.rows.findIndex((r) => String(r.id) === rk);
          return idx >= 0 ? { row: rt.options.rows[idx]!, index: idx } : null;
        },
        recomputeAndRender: hooks.recomputeRows,
        renderEditBanner: hooks.renderEditBanner,
        updateSelectionSummary: hooks.updateSelectionSummary,
      }),
  };
}

describe('T5.1: Row replacement and edit ownership', () => {
  it('rolls back rejected host commits, retries validly, and resets edit state only on dataset replacement', async () => {
    const fixture = createOrderFixture();
    const { rt, hooks, commit } = createHarnessRuntime(fixture);

    // 1. Rejected edit rolls back optimistic value and keeps retry batch
    const badChange: TableCellChange = {
      rowKey: 'ORD-1',
      columnKey: 'amount',
      previousValue: 1200,
      nextValue: -50,
      row: fixture.rows[0]!,
    };
    const rejectedOk = await commit([badChange]);
    expect(rejectedOk).toBe(false);
    expect(rt.options.rows[0]?.amount).toBe(1200);
    expect(rt.lastEditError).toContain('Negative amounts are not allowed');
    expect(rt.lastFailedBatch).toHaveLength(1);
    expect(fixture.saveLog).toHaveLength(0);

    // 2. Valid edit persists via host callback and pushes to edit history
    const goodChange: TableCellChange = {
      rowKey: 'ORD-1',
      columnKey: 'amount',
      previousValue: 1200,
      nextValue: 1450,
      row: fixture.rows[0]!,
    };
    const acceptedOk = await commit([goodChange]);
    expect(acceptedOk).toBe(true);
    expect(rt.options.rows[0]?.amount).toBe(1450);
    expect(rt.editHistory.canUndo).toBe(true);
    expect(fixture.saveLog).toHaveLength(1);
    expect(fixture.rows[0]?.amount).toBe(1450);

    // 3. Stage a batch draft on ORD-2; presentation update (same rows ref) preserves drafts & history
    const stageOk = stageDraftCellChange(
      rt.draftChanges,
      { row: rt.options.rows[1]!, index: 1 },
      rt.columns[2],
      'ORD-2',
      999,
      rt.draftRevisions,
      () => ++rt.draftRevisionSeq,
      rt.options,
      rt.messages
    );
    expect(stageOk).toBe(true);
    expect(rt.draftChanges.size).toBe(1);
    expect(rt.editHistory.canUndo).toBe(true);

    // 4. Dataset replacement clears drafts, editHistory, commit tracks, and advances dataEpoch
    const prevEpoch = rt.dataEpoch;
    const hadDrafts = resetTableEditStateForDatasetReplacement(rt, hooks);
    expect(hadDrafts).toBe(true);
    expect(rt.dataEpoch).toBe(prevEpoch + 1);
    expect(rt.draftChanges.size).toBe(0);
    expect(rt.editHistory.canUndo).toBe(false);
    expect(rt.lastFailedBatch).toBeNull();
  });

  it('ignores stale in-flight commits and draft saves after controlled row replacement', async () => {
    let releaseCommit!: (ok: boolean) => void;
    const fixture = createOrderFixture();
    const onCellEdit = vi.fn();
    const { rt, hooks, commit } = createHarnessRuntime(fixture, {
      onBeforeEditCommit: () =>
        new Promise<boolean>((resolve) => {
          releaseCommit = resolve;
        }),
      onCellEdit,
    });

    const pendingPromise = commit([
      {
        rowKey: 'ORD-1',
        columnKey: 'amount',
        previousValue: 1200,
        nextValue: 1500,
        row: fixture.rows[0]!,
      },
    ]);

    // Controlled host replaces rows before async commit completes
    resetTableEditStateForDatasetReplacement(rt, hooks);
    rt.options = {
      ...rt.options,
      rows: [{ id: 'ORD-1', account: 'Northstar', amount: 2222 }],
    };

    releaseCommit(true);
    const result = await pendingPromise;
    expect(result).toBe(false);
    expect(rt.options.rows[0]?.amount).toBe(2222);
    expect(onCellEdit).not.toHaveBeenCalled();

    // Verify batch draft commit also discards stale in-flight response across epoch bump
    let releaseDrafts!: (res: { acceptedRowKeys?: string[]; rejectedRows?: Record<string, string> }) => void;
    rt.options = {
      ...rt.options,
      rows: [{ id: 'ORD-1', account: 'Northstar', amount: 2222 }],
      onSaveDrafts: () =>
        new Promise((resolve) => {
          releaseDrafts = resolve;
        }),
    };
    stageDraftCellChange(
      rt.draftChanges,
      { row: rt.options.rows[0]!, index: 0 },
      rt.columns[2],
      'ORD-1',
      3333,
      rt.draftRevisions,
      () => ++rt.draftRevisionSeq,
      rt.options,
      rt.messages
    );

    const draftSavePromise = commitDraftChanges({
      allDrafts: Array.from(rt.draftChanges.values()),
      draftChanges: rt.draftChanges,
      draftRevisions: rt.draftRevisions,
      editHistory: rt.editHistory,
      messages: rt.messages,
      getOptions: () => rt.options,
      setOptions: (next) => {
        rt.options = next;
      },
      getColumns: () => rt.columns,
      getDataEpoch: () => rt.dataEpoch,
      isDestroyed: () => rt.destroyed,
      isSaving: () => rt.savingDrafts,
      setSaving: (saving) => {
        rt.savingDrafts = saving;
      },
      setStatusText: (text) => {
        rt.lastDraftStatusText = text;
      },
      findDataRowByKey: (rk) => {
        const idx = rt.options.rows.findIndex((r) => String(r.id) === rk);
        return idx >= 0 ? { row: rt.options.rows[idx]!, index: idx } : null;
      },
      recomputeRows: hooks.recomputeRows,
      renderDraftBar: hooks.renderDraftBar,
      renderVisibleRows: hooks.renderVisibleRows,
      getDraftChangesSnapshot: () => Array.from(rt.draftChanges.values()),
    });

    resetTableEditStateForDatasetReplacement(rt, hooks);
    rt.options = { ...rt.options, rows: [{ id: 'ORD-1', account: 'Refreshed', amount: 5555 }] };
    releaseDrafts({ acceptedRowKeys: ['ORD-1'] });
    const draftRes = await draftSavePromise;
    expect(draftRes.savedRowKeys).toEqual([]);
    expect(rt.options.rows[0]?.amount).toBe(5555);
  });

  it('prunes deleted rows from drafts and edit history on applyTableTransaction while preserving untouched rows', () => {
    const fixture = createOrderFixture();
    const { rt, hooks } = createHarnessRuntime(fixture);

    // Push edits on ORD-1 and ORD-2
    rt.editHistory.push([
      { rowKey: 'ORD-1', columnKey: 'amount', previousValue: 1200, nextValue: 1300, row: fixture.rows[0]! },
    ]);
    rt.editHistory.push([
      { rowKey: 'ORD-2', columnKey: 'amount', previousValue: 850, nextValue: 900, row: fixture.rows[1]! },
    ]);
    stageDraftCellChange(
      rt.draftChanges,
      { row: fixture.rows[0]!, index: 0 },
      rt.columns[2],
      'ORD-1',
      1350
    );
    stageDraftCellChange(
      rt.draftChanges,
      { row: fixture.rows[1]!, index: 1 },
      rt.columns[2],
      'ORD-2',
      950
    );

    // Transaction removes ORD-2, adds ORD-3; ORD-1 draft & history must survive
    const txRes = applyTableTransaction(rt, hooks, {
      remove: ['ORD-2'],
      add: [{ id: 'ORD-3', account: 'Summit', amount: 600 }],
    });

    expect(txRes).toEqual({ added: 1, updated: 0, removed: 1 });
    expect(rt.draftChanges.has(makeTableCellKey('ORD-1', 'amount'))).toBe(true);
    expect(rt.draftChanges.has(makeTableCellKey('ORD-2', 'amount'))).toBe(false);
    expect(rt.editHistory.canUndo).toBe(true);
    expect(rt.editHistory.undo()).toEqual([
      { rowKey: 'ORD-1', columnKey: 'amount', previousValue: 1300, nextValue: 1200, row: fixture.rows[0]! },
    ]);
  });
});
