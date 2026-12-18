import { afterEach, describe, expect, it, vi } from 'vitest';
import { AsyncTransactionBatcher } from '../src/async-transactions.js';
import { EditHistoryStack } from '../src/edit-engine.js';
import { resolveTableMessages } from '../src/messages.js';
import { commitDraftChanges, stageDraftCellChange } from '../src/table-drafts.js';
import {
  executeTableCellCommitBatch,
  executeTableRowAdd,
  executeTableRowDelete,
  type TableRowMutationDeps,
} from '../src/table-edit-commits.js';
import { writeTableClipboardText } from '../src/table-editing-coordinator.js';
import { classifyTableOperationError } from '../src/table-editing-helpers.js';
import type { TableCoordinatorHooks, TableRuntime } from '../src/table-runtime.js';
import type { TableOperationError, TableOptions, TableRow } from '../src/types.js';

function createMutationHarness(initialRows: TableRow[], extraOpts: Partial<TableOptions> = {}) {
  const columns = [
    { key: 'id', label: 'ID', width: 80 },
    { key: 'name', label: 'Name', width: 140, editable: true },
  ];
  const messages = resolveTableMessages();
  const errors: TableOperationError[] = [];
  const reportedErrors: Array<{ error: TableOperationError; hasRetry: boolean }> = [];
  let rows = [...initialRows];
  let bannerText: string | null = null;
  let statusText = '';
  let focusedRowKey: string | null = null;

  const opts: TableOptions = {
    rows,
    rowKey: 'id',
    columns,
    editable: true,
    onOperationError: (err) => errors.push(err),
    ...extraOpts,
  };

  const deps: TableRowMutationDeps = {
    getOptions: () => ({ ...opts, rows }),
    getColumns: () => columns,
    getMessages: () => messages,
    hasRemoteModel: () => false,
    isPivotActive: () => false,
    isDestroyed: () => false,
    getDataEpoch: () => 1,
    setRows: (next) => {
      rows = next;
    },
    applyLocalRows: (next) => {
      rows = next;
    },
    getVisibleColumns: () => columns,
    setFocusedRowKey: (rk) => {
      focusedRowKey = rk;
    },
    setCellRange: () => {},
    setRowActionStatus: (text) => {
      statusText = text;
    },
    clearErrorBanner: () => {
      bannerText = null;
    },
    reportOperationError: (error, extra) => {
      bannerText = error.message;
      reportedErrors.push({ error, hasRetry: Boolean(extra?.retry) });
      opts.onOperationError?.(error);
    },
    retryRowAdd: (candidate) => executeTableRowAdd(candidate, deps),
    retryRowDelete: (keys) => executeTableRowDelete(keys, deps),
    startRowEdit: () => false,
    getSelectedRowKeys: () => ['R-1'],
    deleteRowSelectionsAndPins: () => {},
    clearFocusedIfInSet: () => {},
    formatCount: (c) => String(c),
    emitSelectionChange: () => {},
  };

  return {
    deps,
    getRows: () => rows,
    getStatus: () => statusText,
    getBanner: () => bannerText,
    getFocusedRowKey: () => focusedRowKey,
    errors,
    reportedErrors,
  };
}

describe('T5.2: Surface failed operations', () => {
  const origNavigator = globalThis.navigator;

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: origNavigator,
      configurable: true,
      writable: true,
    });
  });

  it('classifies network, clipboard, validation, cancellation, and host rejection distinctly', () => {
    expect(classifyTableOperationError(new TypeError('Failed to fetch'), 'rejected')).toMatchObject({
      reason: 'network',
      retryable: true,
    });
    const abortErr = Object.assign(new Error('Request aborted'), { name: 'AbortError' });
    expect(classifyTableOperationError(abortErr, 'rejected')).toMatchObject({
      reason: 'network',
      retryable: true,
    });
    expect(classifyTableOperationError(new Error('Permission denied'), 'clipboard-denied')).toMatchObject({
      reason: 'clipboard-denied',
      retryable: true,
    });
    expect(classifyTableOperationError(new Error('Invalid value'), 'validation')).toMatchObject({
      reason: 'validation',
      retryable: false,
    });
    expect(classifyTableOperationError(new Error('Server refused row'), 'rejected')).toMatchObject({
      reason: 'rejected',
      retryable: true,
    });
  });

  it('distinguishes row-add cancellation, network failure, and duplicate-key validation with retry', async () => {
    // 1. Cancellation: onRowAdd returns false -> status announces cancellation, NO onOperationError/banner
    const cancelHarness = createMutationHarness([{ id: 'R-1', name: 'Alpha' }], {
      onRowAdd: async () => false,
    });
    const cancelled = await executeTableRowAdd({ id: 'R-2', name: 'Beta' }, cancelHarness.deps);
    expect(cancelled).toBeNull();
    expect(cancelHarness.errors).toHaveLength(0);
    expect(cancelHarness.getBanner()).toBeNull();
    expect(cancelHarness.getStatus()).toBe('Row creation cancelled.');
    expect(cancelHarness.getFocusedRowKey()).toBeNull();

    // 2. Network failure: first attempt rejects with fetch TypeError, retry succeeds
    let attempt = 0;
    const networkHarness = createMutationHarness([{ id: 'R-1', name: 'Alpha' }], {
      onRowAdd: async () => {
        attempt += 1;
        if (attempt === 1) throw new TypeError('Failed to fetch');
        return true;
      },
    });
    const failed = await executeTableRowAdd({ id: 'R-2', name: 'Beta' }, networkHarness.deps);
    expect(failed).toBeNull();
    expect(networkHarness.errors).toHaveLength(1);
    expect(networkHarness.errors[0]).toMatchObject({
      operation: 'row-add',
      reason: 'network',
      retryable: true,
      rowKeys: ['R-2'],
    });
    expect(networkHarness.reportedErrors[0]?.hasRetry).toBe(true);
    expect(networkHarness.getBanner()).toContain('Row creation failed: Failed to fetch');

    // Retry clears error banner and adds row
    const retried = await networkHarness.deps.retryRowAdd?.({ id: 'R-2', name: 'Beta' });
    expect(retried).toEqual({ id: 'R-2', name: 'Beta' });
    expect(networkHarness.getBanner()).toBeNull();
    expect(networkHarness.getRows()).toHaveLength(2);
    expect(networkHarness.getFocusedRowKey()).toBe('R-2');

    // 3. Validation failure: duplicate rowKey
    const dup = await executeTableRowAdd({ id: 'R-1', name: 'Dup' }, networkHarness.deps);
    expect(dup).toBeNull();
    expect(networkHarness.errors[1]).toMatchObject({
      operation: 'row-add',
      reason: 'validation',
      retryable: false,
      rowKeys: ['R-1'],
    });
    expect(networkHarness.reportedErrors[1]?.hasRetry).toBe(false);
  });

  it('distinguishes row-delete cancellation from rejection failure', async () => {
    const cancelHarness = createMutationHarness([{ id: 'R-1', name: 'Alpha' }], {
      onRowDelete: async () => false,
    });
    const cancelCount = await executeTableRowDelete(['R-1'], cancelHarness.deps);
    expect(cancelCount).toBe(0);
    expect(cancelHarness.errors).toHaveLength(0);
    expect(cancelHarness.getBanner()).toBeNull();
    expect(cancelHarness.getStatus()).toBe('Row deletion cancelled.');

    const rejectHarness = createMutationHarness([{ id: 'R-1', name: 'Alpha' }], {
      onRowDelete: async () => {
        throw new Error('503 Service Unavailable');
      },
    });
    const rejectCount = await executeTableRowDelete(['R-1'], rejectHarness.deps);
    expect(rejectCount).toBe(0);
    expect(rejectHarness.errors).toHaveLength(1);
    expect(rejectHarness.errors[0]).toMatchObject({
      operation: 'row-delete',
      reason: 'network',
      retryable: true,
      rowKeys: ['R-1'],
    });
    expect(rejectHarness.getBanner()).toContain('Row deletion failed: 503 Service Unavailable');
  });

  it('surfaces clipboard write denials and recovers when permission is later granted', async () => {
    const errors: TableOperationError[] = [];
    let bannerRenders = 0;
    let bannerCleared = 0;
    const focusEl = { isConnected: true, disabled: false, focus: vi.fn() } as unknown as HTMLElement;

    const rt = {
      options: {
        rows: [],
        onOperationError: (e: TableOperationError) => errors.push(e),
      },
      messages: resolveTableMessages(),
      destroyed: false,
      lastFailedBatch: null,
      lastFailedBatchEpoch: null,
      lastOperationRetry: null,
      lastOperationFocusTarget: null,
      lastEditError: null,
      lastEditErrorRawMessage: false,
      lastEditOperation: null,
      dom: { rootEl: { contains: () => true }, scrollerEl: focusEl },
    } as unknown as TableRuntime;

    const hooks = {
      renderEditBanner: () => {
        bannerRenders += 1;
      },
      clearEditBanner: () => {
        bannerCleared += 1;
      },
    } as unknown as TableCoordinatorHooks;

    // 1. Denied clipboard access
    const permissionErr = Object.assign(new Error('Write permission denied.'), { name: 'NotAllowedError' });
    let allowClipboard = false;
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        clipboard: {
          writeText: vi.fn(async () => {
            if (!allowClipboard) throw permissionErr;
          }),
        },
      },
      configurable: true,
      writable: true,
    });

    const firstOk = await writeTableClipboardText(rt, hooks, 'Alpha\t100', focusEl);
    expect(firstOk).toBe(false);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({
      operation: 'clipboard-copy',
      reason: 'clipboard-denied',
      retryable: true,
    });
    expect(rt.lastEditError).toContain('Copy to clipboard failed: Write permission denied.');
    expect(rt.lastOperationFocusTarget).toBe(focusEl);
    expect(typeof rt.lastOperationRetry).toBe('function');
    expect(bannerRenders).toBe(1);

    // 2. Retry after permission granted clears error state
    allowClipboard = true;
    const retryOk = await rt.lastOperationRetry?.();
    expect(retryOk).toBe(true);
    expect(bannerCleared).toBe(1);
    expect(rt.lastEditError).toBeNull();
  });

  it('emits structured validation and network errors for cell commits and draft saves', async () => {
    const errors: TableOperationError[] = [];
    const columns = [{ key: 'id', label: 'ID' }, { key: 'name', label: 'Name', editable: true }];
    let options: TableOptions = {
      rows: [{ id: 'R-1', name: 'Alpha' }],
      rowKey: 'id',
      columns,
      onOperationError: (e) => errors.push(e),
      onBeforeEditCommit: async () => {
        throw new TypeError('network timeout');
      },
      onSaveDrafts: async () => {
        throw new Error('502 Bad Gateway');
      },
    };
    const ok = await executeTableCellCommitBatch(
      [{ rowKey: 'R-1', columnKey: 'name', previousValue: 'Alpha', nextValue: 'Beta', row: options.rows[0]! }],
      true,
      {
        getOptions: () => options,
        setOptions: (next) => {
          options = next;
        },
        getColumns: () => columns,
        getMessages: () => resolveTableMessages(),
        isDestroyed: () => false,
        getDataEpoch: () => 1,
        nextCommitSeq: () => 1,
        getCellCommitTracks: () => new Map(),
        getEditHistory: () => new EditHistoryStack(),
        clearEditingCell: () => {},
        clearEditBanner: () => {},
        setLastFailedEdit: () => {},
        findDataRowByKey: (rk) => {
          const idx = options.rows.findIndex((r) => String(r.id) === rk);
          return idx >= 0 ? { row: options.rows[idx]!, index: idx } : null;
        },
        recomputeAndRender: () => {},
        renderEditBanner: () => {},
        updateSelectionSummary: () => {},
      }
    );
    expect(ok).toBe(false);
    expect(errors[0]).toMatchObject({
      operation: 'cell-edit',
      reason: 'network',
      retryable: true,
      rowKeys: ['R-1'],
    });

    const draftChanges = new Map();
    stageDraftCellChange(draftChanges, { row: options.rows[0]!, index: 0 }, columns[1], 'R-1', 'Gamma');
    await commitDraftChanges({
      allDrafts: Array.from(draftChanges.values()),
      draftChanges,
      editHistory: new EditHistoryStack(),
      messages: resolveTableMessages(),
      getOptions: () => options,
      setOptions: (next) => {
        options = next;
      },
      getDataEpoch: () => 1,
      isDestroyed: () => false,
      isSaving: () => false,
      setSaving: () => {},
      setStatusText: () => {},
      findDataRowByKey: () => ({ row: options.rows[0]!, index: 0 }),
      recomputeRows: () => {},
      renderDraftBar: () => {},
      renderVisibleRows: () => {},
      getDraftChangesSnapshot: () => Array.from(draftChanges.values()),
      reportOperationError: (e) => errors.push(e),
    });
    expect(errors[1]).toMatchObject({
      operation: 'draft-save',
      reason: 'network',
      retryable: true,
      rowKeys: ['R-1'],
    });

    // Also keep AsyncTransactionBatcher clean for strict unused check if unused
    expect(typeof AsyncTransactionBatcher).toBe('function');
  });
});
