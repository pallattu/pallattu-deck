import { diffUpdatedRows } from './async-transactions.js';
import { applyConflictResolutions } from './conflict-resolution.js';
import { openConflictResolutionDialog } from './conflict-dialog.js';
import { runCrossValidation } from './cross-validation.js';
import { applyChangesToRows, findIdentityMutatingRowKey, isColumnEditable } from './edit-engine.js';
import { openEditHistoryDialog } from './edit-history-dialog.js';
import { applyRowTransaction, applyRowTransactionSequence } from './remote-row-model.js';
import { buildRowEditChanges, createRowEditSession, syncRowEditDomErrors, validateRowEditSession } from './row-editing.js';
import { findMaterializedDisplayRowIndex } from './remote-view.js';
import { getTableRowKey, makeTableCellKey } from './row-model.js';
import { commitDraftChanges, stageDraftCellChange } from './table-drafts.js';
import { executeTableCellCommitBatch, executeTableRowAdd, executeTableRowDelete } from './table-edit-commits.js';
import { classifyTableOperationError } from './table-editing-helpers.js';
import { renderTableDraftBar, renderTableEditBanner } from './table-overlays.js';
import {
  destroyActiveCellEditor,
  findTableDataRowByKey,
  formatTableCount,
  getTableDisplayRowKey,
  getTableVisibleColumns,
  isTablePivotActive,
  type TableCoordinatorHooks,
  type TableRuntime,
} from './table-runtime.js';
import {
  enforceTableSelectionRules,
  getTableEffectiveSelectedRowKeys,
} from './table-selection-find-coordinator.js';
import { findAdjacentEditableTableCell } from './table-viewport-wiring.js';
import type {
  TableAsyncTransactionResult,
  TableCellChange,
  TableCellCoords,
  TableColumn,
  TableConflictResolutionChoice,
  TableDraftCellChange,
  TableEditHistoryEntry,
  TableOperationError,
  TableOptions,
  TableRecordConflict,
  TableRow,
  TableRowTransaction,
  TableValidationError,
} from './types.js';

function captureActiveOperationFocusTarget(rt: TableRuntime, explicitTarget?: HTMLElement | null): HTMLElement | null {
  if (explicitTarget) return explicitTarget;
  if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
    if (rt.dom?.rootEl?.contains(document.activeElement)) {
      return document.activeElement;
    }
  }
  return rt.dom?.scrollerEl ?? null;
}

export function clearTableOperationErrorState(rt: TableRuntime, hooks?: Pick<TableCoordinatorHooks, 'clearEditBanner'>): void {
  rt.lastFailedBatch = null;
  rt.lastFailedBatchEpoch = null;
  rt.lastOperationRetry = null;
  rt.lastOperationFocusTarget = null;
  rt.lastEditError = null;
  rt.lastEditErrorRawMessage = false;
  rt.lastEditOperation = null;
  hooks?.clearEditBanner();
}

export function reportTableOperationError(
  rt: TableRuntime,
  hooks: Pick<TableCoordinatorHooks, 'renderEditBanner'>,
  error: TableOperationError,
  options?: {
    rawMessage?: boolean;
    retry?: () => Promise<unknown>;
    showBanner?: boolean;
    focusTarget?: HTMLElement | null;
  }
): void {
  rt.lastOperationFocusTarget = captureActiveOperationFocusTarget(rt, options?.focusTarget);
  if (options?.showBanner !== false) {
    rt.lastFailedBatch = null;
    rt.lastFailedBatchEpoch = null;
    rt.lastOperationRetry = options?.retry ?? null;
    rt.lastEditError = error.message;
    rt.lastEditErrorRawMessage = options?.rawMessage ?? true;
    rt.lastEditOperation = error.operation;
    hooks.renderEditBanner();
  }
  rt.options.onOperationError?.(error);
}

export async function writeTableClipboardText(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  text: string,
  focusTarget?: HTMLElement | null
): Promise<boolean> {
  const writeText =
    typeof navigator !== 'undefined' && navigator.clipboard?.writeText
      ? (value: string) => navigator.clipboard.writeText(value)
      : null;
  if (!writeText) {
    reportTableOperationError(
      rt,
      hooks,
      {
        operation: 'clipboard-copy',
        reason: 'clipboard-denied',
        message: rt.messages.clipboardUnavailable,
        retryable: true,
      },
      {
        rawMessage: true,
        focusTarget,
        retry: () => writeTableClipboardText(rt, hooks, text, focusTarget),
      }
    );
    return false;
  }
  try {
    await writeText(text);
    if (!rt.destroyed && rt.lastEditOperation === 'clipboard-copy') {
      clearTableOperationErrorState(rt, hooks);
    }
    return true;
  } catch (err) {
    if (rt.destroyed) return false;
    const classified = classifyTableOperationError(err, 'clipboard-denied');
    const detail = classified.message || rt.messages.clipboardUnavailable;
    const message = rt.messages.clipboardCopyFailed(detail);
    reportTableOperationError(
      rt,
      hooks,
      {
        operation: 'clipboard-copy',
        reason: 'clipboard-denied',
        message,
        retryable: true,
        cause: err,
      },
      {
        rawMessage: true,
        focusTarget,
        retry: () => writeTableClipboardText(rt, hooks, text, focusTarget),
      }
    );
    return false;
  }
}

function findVisibleDisplayRowIndex(rt: TableRuntime, rowKey: string): number {
  return findMaterializedDisplayRowIndex(
    rt.displayRows,
    (entry) => entry.kind === 'data' && getTableDisplayRowKey(rt, entry.row, entry.dataIndex) === rowKey
  );
}

function revealEditTarget(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  displayIndex: number,
  columnKey: string,
  visibleCols: TableColumn[]
): void {
  const prevScrollLeft = rt.dom?.scrollerEl?.scrollLeft ?? 0;
  hooks.ensureRowVisible(displayIndex);
  hooks.ensureColumnVisible(columnKey, visibleCols);
  if (rt.dom?.scrollerEl && rt.dom.scrollerEl.scrollLeft !== prevScrollLeft) {
    hooks.renderHeader();
  }
}

function collectRemovedTransactionKeys(
  rows: TableRow[],
  options: TableOptions,
  removeItems: Array<string | TableRow> | undefined
): Set<string> {
  const removedKeys = new Set<string>();
  if (!removeItems || removeItems.length === 0) return removedKeys;
  const keyTargets = new Set<string>();
  const refTargets = new Set<TableRow>();
  for (const item of removeItems) {
    if (typeof item === 'string') keyTargets.add(item);
    else refTargets.add(item);
  }
  rows.forEach((row, idx) => {
    const rk = getTableRowKey(options, row, idx);
    if (keyTargets.has(rk) || refTargets.has(row)) {
      removedKeys.add(rk);
    }
  });
  return removedKeys;
}

function collectUpdatedTransactionKeys(
  rows: TableRow[],
  options: TableOptions,
  updateItems: TableRow[] | undefined,
  removedKeys: ReadonlySet<string>
): Set<string> {
  const updatedKeys = new Set<string>();
  if (!updateItems || updateItems.length === 0) return updatedKeys;
  const candidateKeys = new Set<string>();
  updateItems.forEach((row, idx) => {
    candidateKeys.add(getTableRowKey(options, row, idx));
  });
  rows.forEach((row, idx) => {
    const rk = getTableRowKey(options, row, idx);
    if (!removedKeys.has(rk) && candidateKeys.has(rk)) {
      updatedKeys.add(rk);
    }
  });
  return updatedKeys;
}

function pruneEditStateForTransaction(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  removedKeys: ReadonlySet<string>,
  touchedKeys: ReadonlySet<string>
): boolean {
  let draftsMutated = false;
  if (removedKeys.size > 0) {
    rt.editHistory.pruneRowKeys(removedKeys);
    rt.editHistoryLog?.pruneRowKeys(removedKeys);
    for (const [cellKey, draft] of Array.from(rt.draftChanges.entries())) {
      if (removedKeys.has(draft.rowKey)) {
        rt.draftChanges.delete(cellKey);
        rt.draftRevisions.delete(cellKey);
        draftsMutated = true;
      }
    }
    if (draftsMutated) {
      rt.lastDraftStatusText = null;
    }
    if (rt.lastFailedBatch) {
      const remainingFailed = rt.lastFailedBatch.filter((ch) => !removedKeys.has(ch.rowKey));
      if (remainingFailed.length !== rt.lastFailedBatch.length) {
        if (remainingFailed.length === 0) {
          rt.lastFailedBatch = null;
          rt.lastFailedBatchEpoch = null;
          rt.lastEditError = null;
          hooks.clearEditBanner();
        } else {
          rt.lastFailedBatch = remainingFailed;
        }
      }
    }
  }
  if (touchedKeys.size > 0) {
    for (const trackKey of Array.from(rt.cellCommitTracks.keys())) {
      const sep = trackKey.indexOf('\0');
      const rk = sep >= 0 ? trackKey.slice(0, sep) : trackKey;
      if (touchedKeys.has(rk)) {
        rt.cellCommitTracks.delete(trackKey);
      }
    }
    if (rt.editingCell && touchedKeys.has(rt.editingCell.rowKey)) {
      destroyActiveCellEditor(rt);
      rt.editingCell = null;
      rt.editingInitialChar = undefined;
    }
    if (rt.rowEditSession && touchedKeys.has(rt.rowEditSession.rowKey)) {
      rt.rowEditSession = null;
    }
  }
  return draftsMutated;
}

export function resetTableEditStateForDatasetReplacement(
  rt: TableRuntime,
  hooks?: Pick<TableCoordinatorHooks, 'clearEditBanner'>
): boolean {
  rt.fillDragCleanup?.();
  rt.fillDragCleanup = null;
  rt.asyncBatcher?.cancelPending();
  if (rt.flashTimer !== null) {
    clearTimeout(rt.flashTimer);
    rt.flashTimer = null;
  }
  rt.flashedCells?.clear();
  rt.dataEpoch += 1;
  rt.cellCommitTracks.clear();
  const hadDrafts = rt.draftChanges.size > 0;
  rt.draftChanges.clear();
  rt.draftRevisions.clear();
  rt.pendingConflicts = [];
  rt.conflictDialog?.close(false);
  rt.conflictDialog = null;
  cancelTableCrossValidation(rt);
  rt.activeDraftSaveId = null;
  rt.savingDrafts = false;
  rt.lastDraftStatusText = null;
  clearTableOperationErrorState(rt, hooks);
  rt.editHistory.clear();
  rt.editHistoryLog?.clear();
  rt.editHistoryDialog?.close(false);
  rt.editHistoryDialog = null;
  destroyActiveCellEditor(rt);
  rt.editingCell = null;
  rt.editingInitialChar = undefined;
  rt.rowEditSession = null;
  return hadDrafts;
}

export function applyLocalRowMutation(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  nextRows: TableRow[],
  deletedRowKeys?: ReadonlySet<string>
): void {
  rt.fillDragCleanup?.();
  rt.fillDragCleanup = null;
  destroyActiveCellEditor(rt);
  rt.editingCell = null;
  rt.editingInitialChar = undefined;
  rt.rowEditSession = null;
  rt.options = { ...rt.options, rows: nextRows };

  let draftsMutated = false;
  if (deletedRowKeys && deletedRowKeys.size > 0) {
    for (const [cellKey, draft] of Array.from(rt.draftChanges.entries())) {
      if (deletedRowKeys.has(draft.rowKey)) {
        rt.draftChanges.delete(cellKey);
        rt.draftRevisions.delete(cellKey);
        draftsMutated = true;
      }
    }
    for (const trackKey of Array.from(rt.cellCommitTracks.keys())) {
      const sep = trackKey.indexOf('\0');
      const rk = sep >= 0 ? trackKey.slice(0, sep) : trackKey;
      if (deletedRowKeys.has(rk)) {
        rt.cellCommitTracks.delete(trackKey);
      }
    }
    if (draftsMutated) {
      rt.lastDraftStatusText = null;
    }
    if (rt.lastFailedBatch) {
      const remainingFailed = rt.lastFailedBatch.filter((ch) => !deletedRowKeys.has(ch.rowKey));
      if (remainingFailed.length !== rt.lastFailedBatch.length) {
        if (remainingFailed.length === 0) {
          rt.lastFailedBatch = null;
          rt.lastFailedBatchEpoch = null;
          rt.lastEditError = null;
          hooks.clearEditBanner();
        } else {
          rt.lastFailedBatch = remainingFailed;
        }
      }
    }
    rt.editHistory.pruneRowKeys(deletedRowKeys);
    rt.editHistoryLog?.pruneRowKeys(deletedRowKeys);
  }

  hooks.resolveColumns();
  hooks.syncColumnOrderWithColumns();
  const selectionChanged = enforceTableSelectionRules(rt);
  hooks.recomputeRows();
  hooks.renderDraftBar();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  hooks.renderTotalsRow();
  hooks.syncPanels();
  if (selectionChanged) hooks.emitSelectionChange?.();
  if (draftsMutated) {
    rt.options.onDraftsChange?.(getTableDraftChanges(rt));
  }
}

export function applyTableTransaction(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  tx: TableRowTransaction
): { added: number; updated: number; removed: number } {
  const prevRows = rt.options.rows;
  let result: { rows: TableRow[]; added: number; updated: number; removed: number };
  try {
    result = applyRowTransaction(prevRows, rt.options, tx);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    rt.lastFailedBatch = null;
    rt.lastFailedBatchEpoch = null;
    rt.lastEditError = msg;
    hooks.renderEditBanner();
    throw err;
  }
  const removedKeys = collectRemovedTransactionKeys(prevRows, rt.options, tx.remove);
  const updatedKeys = collectUpdatedTransactionKeys(prevRows, rt.options, tx.update, removedKeys);
  const touchedKeys = new Set<string>([...removedKeys, ...updatedKeys]);
  const draftsMutated = pruneEditStateForTransaction(rt, hooks, removedKeys, touchedKeys);
  rt.options = { ...rt.options, rows: result.rows };
  hooks.resolveColumns();
  hooks.syncColumnOrderWithColumns();
  const selectionChanged = enforceTableSelectionRules(rt);
  hooks.recomputeRows();
  if (draftsMutated) hooks.renderDraftBar();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  hooks.syncPanels();
  if (selectionChanged) hooks.emitSelectionChange?.();
  if (draftsMutated) {
    rt.options.onDraftsChange?.(getTableDraftChanges(rt));
  }
  return { added: result.added, updated: result.updated, removed: result.removed };
}

export function commitTableAsyncTransactionBatch(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  merged: TableRowTransaction,
  queue?: readonly TableRowTransaction[]
): TableAsyncTransactionResult {
  const prevRows = rt.options.rows;
  const txs = queue && queue.length > 0 ? queue : [merged];
  let seq: ReturnType<typeof applyRowTransactionSequence>;
  try {
    seq = applyRowTransactionSequence(prevRows, rt.options, txs);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    rt.lastFailedBatch = null;
    rt.lastFailedBatchEpoch = null;
    rt.lastEditError = msg;
    hooks.renderEditBanner();
    throw err;
  }
  const draftsMutated = pruneEditStateForTransaction(rt, hooks, seq.allRemovedKeys, seq.touchedKeys);
  const changedCells = diffUpdatedRows(
    prevRows,
    seq.updatedRows,
    (row, idx) => getTableRowKey(rt.options, row, idx),
    rt.columns,
    rt.options
  );
  rt.options = { ...rt.options, rows: seq.rows };
  hooks.resolveColumns();
  hooks.syncColumnOrderWithColumns();
  const selectionChanged = enforceTableSelectionRules(rt);
  hooks.recomputeRows();
  if (draftsMutated) hooks.renderDraftBar();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  hooks.syncPanels();
  if (selectionChanged) hooks.emitSelectionChange?.();
  if (draftsMutated) {
    rt.options.onDraftsChange?.(getTableDraftChanges(rt));
  }
  if (changedCells.length > 0) flashTableCells(rt, hooks, changedCells);
  return {
    add: seq.addedRows,
    update: seq.updatedRows,
    remove: seq.removedKeys,
    changedCells,
  };
}

export function flashTableCells(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  cells: Array<{ rowKey: string; columnKey: string; direction?: 'up' | 'down' | 'neutral' }>,
  durationMs = 900
): void {
  if (rt.flashTimer !== null) {
    clearTimeout(rt.flashTimer);
    rt.flashTimer = null;
  }
  rt.flashedCells.clear();
  for (const c of cells) rt.flashedCells.set(makeTableCellKey(c.rowKey, c.columnKey), c.direction ?? 'neutral');
  hooks.renderVisibleRows(false);
  if (rt.flashedCells.size > 0 && durationMs > 0) {
    rt.flashTimer = setTimeout(() => {
      rt.flashTimer = null;
      if (rt.destroyed) return;
      rt.flashedCells.clear();
      hooks.renderVisibleRows(false);
    }, durationMs);
  }
}

export function getTableDraftChanges(rt: TableRuntime) {
  return Array.from(rt.draftChanges.values()).map((d) => ({ ...d }));
}

export function discardTableDrafts(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  rt.draftChanges.clear();
  rt.draftRevisions.clear();
  rt.pendingConflicts = [];
  rt.conflictDialog?.close(false);
  rt.conflictDialog = null;
  cancelTableCrossValidation(rt);
  rt.lastDraftStatusText = null;
  destroyActiveCellEditor(rt);
  rt.editingCell = null;
  rt.editingInitialChar = undefined;
  hooks.renderDraftBar();
  hooks.renderVisibleRows();
  syncTablePendingEditHistory(rt);
  rt.options.onDraftsChange?.([]);
}

function reportRemoteEditUnsupported(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  changes: TableCellChange[] = []
): string {
  const errMsg = rt.messages.remoteEditingUnsupported;
  rt.lastFailedBatch = null;
  rt.lastFailedBatchEpoch = null;
  rt.lastEditError = errMsg;
  destroyActiveCellEditor(rt);
  rt.editingCell = null;
  rt.editingInitialChar = undefined;
  hooks.renderEditBanner();
  rt.options.onEditError?.(new Error(errMsg), changes);
  return errMsg;
}

export function stageTableDraftChange(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  rowKey: string,
  columnKey: string,
  nextValue: unknown
): void {
  if (rt.remoteModel) {
    reportRemoteEditUnsupported(rt, hooks);
    return;
  }
  const entry = findTableDataRowByKey(rt, rowKey);
  const col = rt.columns.find((c) => c.key === columnKey);
  if (!stageDraftCellChange(rt.draftChanges, entry, col, rowKey, nextValue, rt.draftRevisions, () => ++rt.draftRevisionSeq, rt.options, rt.messages)) return;
  rt.lastDraftStatusText = null;
  destroyActiveCellEditor(rt);
  rt.editingCell = null;
  rt.editingInitialChar = undefined;
  hooks.renderDraftBar();
  hooks.renderVisibleRows();
  syncTablePendingEditHistory(rt);
  rt.options.onDraftsChange?.(getTableDraftChanges(rt));
  if (rt.options.validateRow || rt.options.validateBatch) {
    void runTableCrossValidation(rt, hooks);
  }
}

export function stageTableDraftChanges(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  changes: TableCellChange[]
): number {
  if (changes.length === 0) return 0;
  if (rt.remoteModel) {
    reportRemoteEditUnsupported(rt, hooks, changes);
    return 0;
  }
  const colByKey = new Map(rt.columns.map((c) => [c.key, c]));
  let stagedCount = 0;
  for (const ch of changes) {
    const entry = findTableDataRowByKey(rt, ch.rowKey);
    const col = colByKey.get(ch.columnKey);
    if (stageDraftCellChange(rt.draftChanges, entry, col, ch.rowKey, ch.nextValue, rt.draftRevisions, () => ++rt.draftRevisionSeq, rt.options, rt.messages)) {
      stagedCount += 1;
    }
  }
  if (stagedCount === 0) return 0;
  rt.lastDraftStatusText = null;
  destroyActiveCellEditor(rt);
  rt.editingCell = null;
  rt.editingInitialChar = undefined;
  hooks.renderDraftBar();
  hooks.renderVisibleRows();
  hooks.updateSelectionSummary();
  syncTablePendingEditHistory(rt);
  rt.options.onDraftsChange?.(getTableDraftChanges(rt));
  if (rt.options.validateRow || rt.options.validateBatch) {
    void runTableCrossValidation(rt, hooks);
  }
  return stagedCount;
}

export function announceTableStatus(rt: TableRuntime, text: string | null): void {
  const el = rt.dom?.liveAnnouncerEl;
  if (!el) return;
  if (!text) {
    rt.lastAnnouncedStatus = null;
    el.textContent = '';
    return;
  }
  if (rt.lastAnnouncedStatus === text) return;
  rt.lastAnnouncedStatus = text;
  el.textContent = text;
}

export function cancelTableCrossValidation(rt: TableRuntime): void {
  rt.validationSeq = (rt.validationSeq ?? 0) + 1;
  rt.validationAbort?.abort();
  rt.validationAbort = null;
  rt.externalValidationErrors?.clear();
  rt.externalValidationList = [];
}

function getCombinedValidationErrorCount(rt: TableRuntime): number {
  const keys = new Set<string>();
  for (const d of rt.draftChanges.values()) {
    if (d.validationError !== null) keys.add(makeTableCellKey(d.rowKey, d.columnKey));
  }
  if (rt.externalValidationErrors) {
    for (const key of rt.externalValidationErrors.keys()) {
      keys.add(key);
    }
  }
  return keys.size;
}

export function getTableValidationErrors(rt: TableRuntime): TableValidationError[] {
  const combined = new Map<string, TableValidationError>();
  for (const d of rt.draftChanges.values()) {
    if (d.validationError) {
      const k = makeTableCellKey(d.rowKey, d.columnKey);
      combined.set(k, { rowKey: d.rowKey, columnKey: d.columnKey, message: d.validationError });
    }
  }
  for (const err of rt.externalValidationList ?? []) {
    const k = makeTableCellKey(err.rowKey, err.columnKey);
    if (!combined.has(k)) combined.set(k, { ...err });
  }
  if (rt.rowEditSession) {
    for (const [colKey, message] of rt.rowEditSession.errors.entries()) {
      const k = makeTableCellKey(rt.rowEditSession.rowKey, colKey);
      if (!combined.has(k)) {
        combined.set(k, { rowKey: rt.rowEditSession.rowKey, columnKey: colKey, message });
      }
    }
  }
  return Array.from(combined.values());
}

export async function runTableCrossValidation(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks
): Promise<TableValidationError[]> {
  if (!rt.externalValidationErrors) rt.externalValidationErrors = new Map();
  if (!rt.externalValidationList) rt.externalValidationList = [];
  rt.validationAbort?.abort();
  const controller = new AbortController();
  rt.validationAbort = controller;
  const seq = (rt.validationSeq = (rt.validationSeq ?? 0) + 1);
  const epoch = rt.dataEpoch;

  const hasValidators = Boolean(rt.options.validateRow || rt.options.validateBatch);
  if (!hasValidators) {
    const hadAny = rt.externalValidationErrors.size > 0;
    rt.externalValidationErrors.clear();
    rt.externalValidationList = [];
    if (hadAny) {
      if (rt.rowEditSession && rt.dom?.viewportEl) {
        validateRowEditSession(rt.rowEditSession, rt.columns, rt.options);
        syncRowEditDomErrors(rt.dom.viewportEl, rt.rowEditSession);
        hooks.syncPanels();
      } else {
        hooks.renderDraftBar();
        hooks.renderVisibleRows();
      }
    }
    return [];
  }

  let errors: TableValidationError[] = [];
  try {
    errors = await runCrossValidation({
      rows: rt.options.rows,
      options: rt.options,
      columns: rt.columns,
      draftChanges: rt.draftChanges,
      rowEditOverlay: rt.rowEditSession
        ? { rowKey: rt.rowEditSession.rowKey, draftValues: rt.rowEditSession.draftValues }
        : null,
      signal: controller.signal,
    });
  } catch (err) {
    if (seq !== rt.validationSeq || epoch !== rt.dataEpoch || rt.destroyed || controller.signal.aborted) {
      return [];
    }
    const firstRowKey = rt.rowEditSession?.rowKey ?? Array.from(rt.draftChanges.values())[0]?.rowKey ?? '';
    const firstColKey = rt.columns[0]?.key ?? '';
    const message = err instanceof Error ? err.message : String(err);
    errors = firstRowKey && firstColKey ? [{ rowKey: firstRowKey, columnKey: firstColKey, message }] : [];
  }

  if (seq !== rt.validationSeq || epoch !== rt.dataEpoch || rt.destroyed || controller.signal.aborted) {
    return [];
  }
  rt.validationAbort = null;
  rt.externalValidationErrors.clear();
  rt.externalValidationList = errors.map((e) => ({ ...e }));
  for (const err of errors) {
    rt.externalValidationErrors.set(makeTableCellKey(err.rowKey, err.columnKey), err.message);
  }

  if (rt.rowEditSession) {
    validateRowEditSession(rt.rowEditSession, rt.columns, rt.options);
    for (const err of errors) {
      if (err.rowKey === rt.rowEditSession.rowKey && !rt.rowEditSession.errors.has(err.columnKey)) {
        rt.rowEditSession.errors.set(err.columnKey, err.message);
      }
    }
    if (rt.dom?.viewportEl) {
      syncRowEditDomErrors(rt.dom.viewportEl, rt.rowEditSession);
    }
    hooks.syncPanels();
  } else {
    hooks.renderDraftBar();
    hooks.renderVisibleRows();
  }

  return errors.map((e) => ({ ...e }));
}

export function getInvalidTableDraftCells(rt: TableRuntime): TableDraftCellChange[] {
  const byCell = new Map<string, TableDraftCellChange>();
  for (const d of rt.draftChanges.values()) {
    if (d.validationError !== null || d.saveError !== null) {
      byCell.set(makeTableCellKey(d.rowKey, d.columnKey), { ...d });
    }
  }
  for (const ext of rt.externalValidationList ?? []) {
    const key = makeTableCellKey(ext.rowKey, ext.columnKey);
    const existing = byCell.get(key);
    if (existing) continue;
    const draft = rt.draftChanges.get(key);
    if (draft) {
      byCell.set(key, { ...draft, validationError: ext.message });
    } else {
      const entry = findTableDataRowByKey(rt, ext.rowKey);
      const val = entry?.row[ext.columnKey];
      byCell.set(key, {
        rowKey: ext.rowKey,
        columnKey: ext.columnKey,
        originalValue: val,
        draftValue: val,
        validationError: ext.message,
        saveError: null,
      });
    }
  }
  const invalid = Array.from(byCell.values());
  if (invalid.length <= 1) return invalid;

  const sourceRows = rt.processedRows.length > 0 ? rt.processedRows : rt.options.rows;
  const sourceIndexMap = new Map<TableRow, number>();
  for (let i = 0; i < rt.options.rows.length; i++) sourceIndexMap.set(rt.options.rows[i]!, i);
  const rowOrder = new Map<string, number>();
  for (let i = 0; i < sourceRows.length; i++) {
    const row = sourceRows[i]!;
    const key = getTableDisplayRowKey(rt, row, sourceIndexMap.get(row) ?? i);
    if (!rowOrder.has(key)) rowOrder.set(key, i);
  }
  const colOrder = new Map<string, number>();
  getTableVisibleColumns(rt).forEach((col, idx) => colOrder.set(col.key, idx));

  invalid.sort((a, b) => {
    const ra = rowOrder.get(a.rowKey) ?? Number.MAX_SAFE_INTEGER;
    const rb = rowOrder.get(b.rowKey) ?? Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    const ca = colOrder.get(a.columnKey) ?? Number.MAX_SAFE_INTEGER;
    const cb = colOrder.get(b.columnKey) ?? Number.MAX_SAFE_INTEGER;
    if (ca !== cb) return ca - cb;
    return a.rowKey.localeCompare(b.rowKey) || a.columnKey.localeCompare(b.columnKey);
  });
  return invalid;
}

export function focusFirstInvalidTableCell(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  options?: { startEdit?: boolean }
): TableCellCoords | null {
  let visibleCols = getTableVisibleColumns(rt);
  if (rt.rowEditSession && rt.rowEditSession.errors.size > 0) {
    const session = rt.rowEditSession;
    const colKey =
      visibleCols.find((col) => session.errors.has(col.key))?.key ??
      Array.from(session.errors.keys())[0];
    if (!colKey) return null;
    if (!visibleCols.some((col) => col.key === colKey)) {
      hooks.setColumnVisibility(colKey, true);
      visibleCols = getTableVisibleColumns(rt);
    }
    const displayIndex = findVisibleDisplayRowIndex(rt, session.rowKey);
    if (displayIndex >= 0) {
      revealEditTarget(rt, hooks, displayIndex, colKey, visibleCols);
      rt.focusedDisplayIndex = displayIndex;
    }
    rt.focusedRowKey = session.rowKey;
    const coords: TableCellCoords = { rowKey: session.rowKey, columnKey: colKey };
    rt.activeCell = coords;
    rt.rangeAnchor = coords;
    rt.cellRanges = [{ start: coords, end: coords }];
    hooks.renderVisibleRows();
    const fields = rt.dom?.viewportEl?.querySelectorAll<HTMLElement>('[data-pt-row-edit-field]');
    if (fields) {
      for (const field of fields) {
        if (field.dataset.ptRowEditField === colKey) {
          field.focus();
          break;
        }
      }
    }
    return coords;
  }

  const invalid = getInvalidTableDraftCells(rt);
  if (invalid.length === 0) return null;
  const target =
    invalid.find((d) => visibleCols.some((col) => col.key === d.columnKey)) ?? invalid[0]!;

  if (!visibleCols.some((col) => col.key === target.columnKey)) {
    hooks.setColumnVisibility(target.columnKey, true);
    visibleCols = getTableVisibleColumns(rt);
  }

  if (Boolean(rt.options.pagination) && !rt.remoteModel && rt.pageSize > 0) {
    const sourceIndexMap = new Map<TableRow, number>();
    for (let i = 0; i < rt.options.rows.length; i++) sourceIndexMap.set(rt.options.rows[i]!, i);
    const procIdx = rt.processedRows.findIndex(
      (row, idx) => getTableDisplayRowKey(rt, row, sourceIndexMap.get(row) ?? idx) === target.rowKey
    );
    if (procIdx >= 0) {
      const targetPage = Math.floor(procIdx / rt.pageSize);
      if (targetPage !== rt.currentPage) {
        hooks.setPage(targetPage);
      }
    }
  }

  let displayIndex = findVisibleDisplayRowIndex(rt, target.rowKey);
  if (displayIndex < 0 && !rt.remoteModel && (rt.groupBy || rt.options.treeData)) {
    hooks.expandAllGroups();
    displayIndex = findVisibleDisplayRowIndex(rt, target.rowKey);
  }
  if (displayIndex < 0) return null;

  revealEditTarget(rt, hooks, displayIndex, target.columnKey, visibleCols);
  rt.focusedDisplayIndex = displayIndex;
  rt.focusedRowKey = target.rowKey;
  const coords: TableCellCoords = { rowKey: target.rowKey, columnKey: target.columnKey };
  rt.activeCell = coords;
  rt.rangeAnchor = coords;
  rt.cellRanges = [{ start: coords, end: coords }];

  if (options?.startEdit !== false) {
    hooks.startCellEdit(target.rowKey, target.columnKey);
  } else {
    hooks.renderVisibleRows();
    rt.dom?.scrollerEl?.focus();
  }
  return coords;
}

export function closeTableConflictDialog(rt: TableRuntime, restoreFocus = false): void {
  if (!rt.conflictDialog) return;
  const dlg = rt.conflictDialog;
  rt.conflictDialog = null;
  dlg.close(restoreFocus);
}

export function openTableConflictResolver(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  if (rt.pendingConflicts.length === 0 || typeof document === 'undefined') return;
  closeTableConflictDialog(rt, false);
  const opener =
    (document.activeElement instanceof HTMLElement && rt.dom?.rootEl?.contains(document.activeElement)
      ? document.activeElement
      : null) ?? rt.dom?.scrollerEl ?? null;
  rt.conflictDialog = openConflictResolutionDialog({
    initialConflicts: rt.pendingConflicts,
    dir: rt.options.dir === 'rtl' ? 'rtl' : 'ltr',
    openerEl: opener,
    messages: rt.messages,
    onResolve: (resolutions, retrySave) => {
      rt.conflictDialog = null;
      void resolveTableSaveConflicts(rt, hooks, resolutions, retrySave);
    },
    onCancel: () => {
      rt.conflictDialog = null;
    },
  });
}

export async function resolveTableSaveConflicts(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  resolutions?: Record<string, TableConflictResolutionChoice>,
  retrySave = false
) {
  const conflicts = rt.pendingConflicts;
  if (conflicts.length === 0) {
    return {
      savedRowKeys: [] as string[],
      rejectedRows: {} as Record<string, string>,
      validationErrors: 0,
      conflicts: [] as TableRecordConflict[],
    };
  }
  closeTableConflictDialog(rt, false);
  const applied = applyConflictResolutions({
    recordConflicts: conflicts,
    resolutions,
    rows: rt.options.rows,
    draftChanges: rt.draftChanges,
    draftRevisions: rt.draftRevisions,
    nextRevision: () => ++rt.draftRevisionSeq,
    options: rt.options,
  });

  rt.pendingConflicts = [];
  rt.lastDraftStatusText = null;
  rt.options = { ...rt.options, rows: applied.nextRows };
  hooks.recomputeRows();
  hooks.renderDraftBar();
  hooks.renderVisibleRows();
  syncTablePendingEditHistory(rt);
  rt.options.onDraftsChange?.(getTableDraftChanges(rt));

  if (retrySave && applied.retriedRowKeys.length > 0 && rt.draftChanges.size > 0) {
    return saveTableDrafts(rt, hooks);
  }
  return {
    savedRowKeys: [] as string[],
    rejectedRows: {} as Record<string, string>,
    validationErrors: 0,
    conflicts: [] as TableRecordConflict[],
  };
}

export async function saveTableDrafts(rt: TableRuntime, hooks: TableCoordinatorHooks) {
  if (rt.remoteModel) {
    reportRemoteEditUnsupported(rt, hooks);
    return { savedRowKeys: [], rejectedRows: {}, validationErrors: 0 };
  }
  rt.lastAnnouncedStatus = null;
  if (rt.options.validateRow || rt.options.validateBatch) {
    await runTableCrossValidation(rt, hooks);
    if (rt.destroyed) {
      return { savedRowKeys: [], rejectedRows: {}, validationErrors: 0 };
    }
  }
  if ((rt.externalValidationErrors?.size ?? 0) > 0) {
    const totalValidationErrors = getCombinedValidationErrorCount(rt);
    const errText = rt.messages.fixValidationErrors(totalValidationErrors);
    rt.lastDraftStatusText = errText;
    renderTableDraftBarUi(rt, hooks);
    announceTableStatus(rt, errText);
    rt.options.onOperationError?.({
      operation: 'draft-save',
      reason: 'validation',
      message: errText,
      retryable: false,
      rowKeys: Array.from(new Set((rt.externalValidationList ?? []).map((e) => e.rowKey))),
    });
    return { savedRowKeys: [], rejectedRows: {}, validationErrors: totalValidationErrors };
  }
  return commitDraftChanges({
    allDrafts: getTableDraftChanges(rt),
    draftChanges: rt.draftChanges,
    draftRevisions: rt.draftRevisions,
    editHistory: rt.editHistory,
    messages: rt.messages,
    getOptions: () => rt.options,
    setOptions: (next) => { rt.options = next; },
    getColumns: () => rt.columns,
    getDataEpoch: () => rt.dataEpoch,
    isDestroyed: () => rt.destroyed,
    isSaving: () => rt.savingDrafts,
    setSaving: (saving) => { rt.savingDrafts = saving; },
    beginSave: () => {
      const id = ++rt.draftSaveSeq;
      rt.activeDraftSaveId = id;
      rt.savingDrafts = true;
      rt.lastAnnouncedStatus = null;
      return id;
    },
    getActiveSaveId: () => rt.activeDraftSaveId,
    endSave: (saveId) => {
      if (rt.activeDraftSaveId === saveId) {
        rt.activeDraftSaveId = null;
        rt.savingDrafts = false;
      }
    },
    setStatusText: (text) => { rt.lastDraftStatusText = text; },
    announceStatus: (text) => announceTableStatus(rt, text),
    findDataRowByKey: (rk) => findTableDataRowByKey(rt, rk),
    recomputeRows: hooks.recomputeRows,
    renderDraftBar: hooks.renderDraftBar,
    renderVisibleRows: () => hooks.renderVisibleRows(),
    getDraftChangesSnapshot: () => getTableDraftChanges(rt),
    onConflictsDetected: (conflicts) => {
      rt.pendingConflicts = conflicts;
      if (conflicts.length > 0) {
        openTableConflictResolver(rt, hooks);
      } else {
        closeTableConflictDialog(rt, false);
      }
    },
    reportOperationError: (err) => {
      rt.options.onOperationError?.(err);
    },
    onResolveEditHistory: (res) => {
      rt.editHistoryLog?.resolvePendingDraftSave({
        savedChanges: res.savedChanges,
        failedDrafts: res.failedDrafts,
        remainingDrafts: res.remainingDrafts,
        columnLabels: getTableColumnLabelMap(rt),
      });
    },
  });
}

export function renderTableDraftBarUi(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  renderTableDraftBar(
    rt.dom.draftBarEl,
    {
      drafts: getTableDraftChanges(rt),
      lastDraftStatusText: rt.lastDraftStatusText,
      savingDrafts: rt.savingDrafts,
      conflictCount: rt.pendingConflicts?.length ?? 0,
      externalValidationErrorCount: getCombinedValidationErrorCount(rt),
    },
    rt.messages,
    {
      onSaveDrafts: () => { void hooks.saveDrafts(); },
      onDiscardDrafts: () => hooks.discardDrafts(),
      onDismissStatus: () => {
        rt.lastDraftStatusText = null;
        hooks.renderDraftBar();
      },
      onFocusFirstInvalidCell: () => {
        hooks.focusFirstInvalidCell?.();
      },
      onOpenConflicts: () => openTableConflictResolver(rt, hooks),
    }
  );
}

export function startTableCellEdit(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  rowKey: string,
  columnKey: string,
  initialChar?: string
): boolean {
  if (isTablePivotActive(rt) || rt.remoteModel) return false;
  if (rt.options.editMode === 'row') return hooks.startRowEdit(rowKey, columnKey);
  const visibleCols = getTableVisibleColumns(rt);
  const col = visibleCols.find((c) => c.key === columnKey);
  const displayIndex = findVisibleDisplayRowIndex(rt, rowKey);
  const rowEntry = displayIndex >= 0 ? findTableDataRowByKey(rt, rowKey) : null;
  if (!col || displayIndex < 0 || !rowEntry || !isColumnEditable(rt.options, col, rowEntry.row)) {
    return false;
  }
  destroyActiveCellEditor(rt);
  revealEditTarget(rt, hooks, displayIndex, columnKey, visibleCols);
  rt.focusedDisplayIndex = displayIndex;
  rt.focusedRowKey = rowKey;
  rt.activeCell = { rowKey, columnKey };
  rt.rangeAnchor = { rowKey, columnKey };
  rt.cellRanges = [{ start: { rowKey, columnKey }, end: { rowKey, columnKey } }];
  rt.editingCell = { rowKey, columnKey };
  rt.editingInitialChar = initialChar;
  hooks.renderVisibleRows();
  if (rt.dom?.viewportEl?.isConnected && !rt.activeEditorSession) {
    rt.editingCell = null;
    rt.editingInitialChar = undefined;
    hooks.renderVisibleRows();
    return false;
  }
  return true;
}

export function cancelTableCellEdit(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  if (!rt.editingCell) return;
  destroyActiveCellEditor(rt);
  rt.editingCell = null;
  rt.editingInitialChar = undefined;
  hooks.renderVisibleRows();
  rt.dom.scrollerEl.focus();
}

export function startTableRowEdit(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  rowKey: string,
  columnKey?: string
): boolean {
  if (isTablePivotActive(rt) || rt.remoteModel) return false;
  const displayIndex = findVisibleDisplayRowIndex(rt, rowKey);
  const entry = displayIndex >= 0 ? findTableDataRowByKey(rt, rowKey) : null;
  if (!entry || displayIndex < 0) return false;
  const visibleCols = getTableVisibleColumns(rt);
  const focusCol = columnKey
    ? visibleCols.find((col) => col.key === columnKey && isColumnEditable(rt.options, col, entry.row))?.key
    : visibleCols.find((col) => isColumnEditable(rt.options, col, entry.row))?.key;
  if (!focusCol) return false;
  destroyActiveCellEditor(rt);
  revealEditTarget(rt, hooks, displayIndex, focusCol, visibleCols);
  rt.focusedDisplayIndex = displayIndex;
  rt.focusedRowKey = rowKey;
  rt.editingCell = null;
  rt.editingInitialChar = undefined;
  rt.rowEditSession = createRowEditSession(rowKey, entry.row, entry.index, rt.columns, rt.options);
  rt.activeCell = { rowKey, columnKey: focusCol };
  rt.rangeAnchor = { rowKey, columnKey: focusCol };
  rt.cellRanges = [{ start: { rowKey, columnKey: focusCol }, end: { rowKey, columnKey: focusCol } }];
  hooks.syncPanels();
  hooks.renderVisibleRows();
  return true;
}

export function cancelTableRowEdit(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  if (!rt.rowEditSession) return;
  rt.rowEditSession = null;
  cancelTableCrossValidation(rt);
  hooks.syncPanels();
  hooks.renderVisibleRows();
  rt.dom.scrollerEl.focus();
}

export async function commitTableRowEdit(rt: TableRuntime, hooks: TableCoordinatorHooks): Promise<boolean> {
  const session = rt.rowEditSession;
  if (!session || session.saving) return false;
  const syncValid = validateRowEditSession(session, rt.columns, rt.options);
  if (rt.options.validateRow || rt.options.validateBatch) {
    await runTableCrossValidation(rt, hooks);
    if (rt.destroyed || rt.rowEditSession !== session) return false;
  }
  if (!syncValid || session.errors.size > 0) {
    rt.options.onOperationError?.({
      operation: 'row-edit',
      reason: 'validation',
      message: Array.from(session.errors.values())[0] ?? rt.messages.editRejected,
      retryable: false,
      rowKeys: [session.rowKey],
    });
    if (rt.dom?.viewportEl) syncRowEditDomErrors(rt.dom.viewportEl, session);
    hooks.syncPanels();
    hooks.renderVisibleRows();
    return false;
  }
  const changes = buildRowEditChanges(session, rt.columns);
  if (changes.length === 0) {
    hooks.cancelRowEdit();
    return true;
  }
  const colByKey = new Map(rt.columns.map((c) => [c.key, c]));
  const mutatedKey = findIdentityMutatingRowKey(rt.options.rows, rt.options, changes, colByKey);
  if (mutatedKey !== null) {
    const errMsg = rt.messages.rowKeyEditNotSupported(mutatedKey);
    reportTableOperationError(
      rt,
      hooks,
      {
        operation: 'row-edit',
        reason: 'validation',
        message: errMsg,
        retryable: false,
        rowKeys: [mutatedKey],
      },
      { rawMessage: false }
    );
    rt.options.onEditError?.(new Error(errMsg), changes);
    hooks.syncPanels();
    return false;
  }
  const epoch = rt.dataEpoch;
  const isCurrentSession = () => !rt.destroyed && rt.dataEpoch === epoch && rt.rowEditSession === session;
  if (rt.options.onRowEditCommit) {
    session.saving = true;
    hooks.syncPanels();
    try {
      const nextRow = applyChangesToRows(
        [session.originalRow],
        { ...rt.options, rowKey: () => session.rowKey },
        changes,
        false,
        colByKey
      )[0]!;
      const allowed = await rt.options.onRowEditCommit(session.rowKey, changes, nextRow);
      if (!isCurrentSession()) return false;
      if (allowed === false) throw new Error(rt.messages.editRejected);
    } catch (err) {
      session.saving = false;
      if (!isCurrentSession()) return false;
      const classified = classifyTableOperationError(err, 'rejected');
      const errMsg = classified.message || rt.messages.editRejected;
      reportTableOperationError(
        rt,
        hooks,
        {
          operation: 'row-edit',
          reason: classified.reason,
          message: errMsg,
          retryable: classified.retryable,
          cause: err,
          rowKeys: [session.rowKey],
        },
        { rawMessage: false }
      );
      hooks.syncPanels();
      return false;
    }
  }
  if (!isCurrentSession()) return false;
  rt.rowEditSession = null;
  cancelTableCrossValidation(rt);
  hooks.syncPanels();
  return hooks.commitCellChanges(changes, true);
}

export async function commitTableBulkRowEditChanges(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  changes: TableCellChange[]
): Promise<{ applied: number; rejected: string[] }> {
  if (changes.length === 0 || rt.destroyed) return { applied: 0, rejected: [] };
  if (rt.remoteModel) {
    return { applied: 0, rejected: [reportRemoteEditUnsupported(rt, hooks, changes)] };
  }
  const epoch = rt.dataEpoch;
  const colByKey = new Map(rt.columns.map((c) => [c.key, c]));
  const grouped = new Map<string, TableCellChange[]>();
  for (const ch of changes) {
    const list = grouped.get(ch.rowKey) ?? [];
    list.push(ch);
    grouped.set(ch.rowKey, list);
  }

  const approvedChanges: TableCellChange[] = [];
  const rejected: string[] = [];

  for (const [rowKey, rowChanges] of grouped.entries()) {
    if (rt.destroyed || rt.dataEpoch !== epoch) {
      return { applied: 0, rejected: [] };
    }
    const entry = findTableDataRowByKey(rt, rowKey);
    if (!entry) {
      rejected.push(`${rowKey}: ${rt.messages.editRejected}`);
      continue;
    }
    if (rt.options.onRowEditCommit) {
      try {
        const nextRow = applyChangesToRows(
          [entry.row],
          { ...rt.options, rowKey: () => rowKey },
          rowChanges,
          false,
          colByKey
        )[0]!;
        const allowed = await rt.options.onRowEditCommit(rowKey, rowChanges, nextRow);
        if (rt.destroyed || rt.dataEpoch !== epoch) {
          return { applied: 0, rejected: [] };
        }
        if (allowed === false) {
          rejected.push(`${rowKey}: ${rt.messages.editRejected}`);
          continue;
        }
      } catch (err) {
        if (rt.destroyed || rt.dataEpoch !== epoch) {
          return { applied: 0, rejected: [] };
        }
        const msg = err instanceof Error ? err.message : String(err);
        rejected.push(`${rowKey}: ${msg}`);
        continue;
      }
    }
    approvedChanges.push(...rowChanges);
  }

  if (rt.destroyed || rt.dataEpoch !== epoch) {
    return { applied: 0, rejected: [] };
  }

  let applied = 0;
  if (approvedChanges.length > 0) {
    const ok = await hooks.commitCellChanges(approvedChanges, true);
    if (ok) applied = approvedChanges.length;
  }

  if (rejected.length > 0 && !rt.destroyed && rt.dataEpoch === epoch) {
    rt.lastFailedBatch = null;
    rt.lastEditError = rejected.join('; ');
    hooks.renderEditBanner();
  }

  return { applied, rejected };
}

function getRowMutationDeps(rt: TableRuntime, hooks: TableCoordinatorHooks) {
  return {
    getOptions: () => rt.options,
    getColumns: () => rt.columns,
    getMessages: () => rt.messages,
    hasRemoteModel: () => Boolean(rt.remoteModel),
    isPivotActive: () => isTablePivotActive(rt),
    isDestroyed: () => rt.destroyed,
    getDataEpoch: () => rt.dataEpoch,
    setRows: hooks.setRows,
    applyLocalRows: (rows: TableRow[], deletedRowKeys?: ReadonlySet<string>) =>
      applyLocalRowMutation(rt, hooks, rows, deletedRowKeys),
    getVisibleColumns: () => getTableVisibleColumns(rt),
    setFocusedRowKey: hooks.setFocusedRowKey,
    setCellRange: hooks.setCellRange,
    setRowActionStatus: (text: string) => { rt.dom.rowActionStatus.textContent = text; },
    clearErrorBanner: () => {
      if (rt.lastEditOperation === 'row-add' || rt.lastEditOperation === 'row-delete') {
        clearTableOperationErrorState(rt, hooks);
      }
    },
    reportRowMutationError: (msg: string) => {
      rt.lastFailedBatch = null;
      rt.lastFailedBatchEpoch = null;
      rt.lastOperationRetry = null;
      rt.lastEditError = msg;
      rt.lastEditErrorRawMessage = true;
      hooks.renderEditBanner();
    },
    reportOperationError: (error: TableOperationError, options?: { rawMessage?: boolean; retry?: () => Promise<unknown> }) => {
      reportTableOperationError(rt, hooks, error, options);
    },
    retryRowAdd: (candidate: TableRow) => hooks.addRow(candidate),
    retryRowDelete: (keys: string[]) => hooks.deleteRows(keys),
    startRowEdit: hooks.startRowEdit,
    getSelectedRowKeys: () => getTableEffectiveSelectedRowKeys(rt),
    deleteRowSelectionsAndPins: (keys: string[], clearAllMatching = false) => {
      for (const rk of keys) {
        rt.selectedRowKeys.delete(rk);
        rt.excludedRowKeys.delete(rk);
        rt.pinnedRowKeys.delete(rk);
      }
      if (clearAllMatching && !rt.remoteModel && rt.selectionMode === 'allMatching') {
        rt.selectionMode = 'explicit';
        rt.selectedRowKeys.clear();
        rt.excludedRowKeys.clear();
        rt.lastSelectedRowKey = null;
      }
    },
    clearFocusedIfInSet: (keySet: Set<string>) => {
      if (rt.focusedRowKey && keySet.has(rt.focusedRowKey)) {
        rt.focusedRowKey = null;
        rt.focusedDisplayIndex = -1;
      }
    },
    formatCount: (count: number) => formatTableCount(rt, count),
    emitSelectionChange: hooks.emitSelectionChange,
  };
}

export async function addTableRow(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  row?: TableRow
): Promise<TableRow | null> {
  return executeTableRowAdd(row, getRowMutationDeps(rt, hooks));
}

export async function deleteTableRows(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  rowKeys?: string[]
): Promise<number> {
  return executeTableRowDelete(rowKeys, getRowMutationDeps(rt, hooks));
}

export async function commitTableCellChanges(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  changes: TableCellChange[],
  recordHistory = true
): Promise<boolean> {
  return executeTableCellCommitBatch(changes, recordHistory, {
    getOptions: () => rt.options,
    setOptions: (next) => { rt.options = next; },
    getColumns: () => rt.columns,
    getMessages: () => rt.messages,
    hasRemoteModel: () => Boolean(rt.remoteModel),
    isDestroyed: () => rt.destroyed,
    getDataEpoch: () => rt.dataEpoch,
    nextCommitSeq: () => ++rt.commitSeq,
    getCellCommitTracks: () => rt.cellCommitTracks,
    getEditHistory: () => rt.editHistory,
    clearEditingCell: () => {
      destroyActiveCellEditor(rt);
      rt.editingCell = null;
      rt.editingInitialChar = undefined;
    },
    clearEditBanner: hooks.clearEditBanner,
    setLastFailedEdit: (batch, errorMsg) => {
      rt.lastFailedBatch = batch;
      rt.lastFailedBatchEpoch = batch ? rt.dataEpoch : null;
      rt.lastOperationRetry = null;
      rt.lastOperationFocusTarget = batch || errorMsg ? rt.dom?.scrollerEl ?? null : null;
      rt.lastEditError = errorMsg;
      rt.lastEditErrorRawMessage = false;
      rt.lastEditOperation = batch || errorMsg ? 'cell-edit' : null;
    },
    findDataRowByKey: (rk) => findTableDataRowByKey(rt, rk),
    recomputeAndRender: () => {
      hooks.recomputeRows();
      hooks.renderVisibleRows();
    },
    renderEditBanner: hooks.renderEditBanner,
    updateSelectionSummary: hooks.updateSelectionSummary,
    onEditHistoryRecord: ({ status, changes: recordedChanges, error }) => {
      const source = rt.pendingEditHistorySource ?? 'cell';
      rt.editHistoryLog?.record({
        source,
        status,
        changes: recordedChanges,
        columnLabels: getTableColumnLabelMap(rt),
        error,
        undoable: recordHistory && status === 'committed',
      });
    },
  });
}

export async function retryLastFailedTableEdit(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks
): Promise<boolean> {
  if (!rt.lastFailedBatch || rt.destroyed) return false;
  if (rt.lastFailedBatchEpoch !== null && rt.lastFailedBatchEpoch !== rt.dataEpoch) {
    rt.lastFailedBatch = null;
    rt.lastFailedBatchEpoch = null;
    rt.lastEditError = null;
    hooks.clearEditBanner();
    return false;
  }
  const batch = rt.lastFailedBatch;
  rt.lastFailedBatch = null;
  rt.lastFailedBatchEpoch = null;
  return hooks.commitCellChanges(batch, true);
}

export async function undoTableEdit(rt: TableRuntime, hooks: TableCoordinatorHooks): Promise<boolean> {
  const inverse = rt.editHistory.undo();
  if (!inverse) return false;
  const ok = await hooks.commitCellChanges(inverse, false);
  if (!ok) {
    rt.editHistory.redo();
  } else {
    rt.editHistoryLog?.markLatestCommittedUndone();
  }
  return ok;
}

export async function redoTableEdit(rt: TableRuntime, hooks: TableCoordinatorHooks): Promise<boolean> {
  const batch = rt.editHistory.redo();
  if (!batch) return false;
  const ok = await hooks.commitCellChanges(batch, false);
  if (!ok) rt.editHistory.undo();
  return ok;
}

export function clearTableEditBanner(rt: TableRuntime): void {
  rt.dom.editBannerEl.style.display = 'none';
  rt.dom.editBannerEl.innerHTML = '';
}

function restoreOperationFocus(rt: TableRuntime): void {
  const target = rt.lastOperationFocusTarget;
  rt.lastOperationFocusTarget = null;
  if (
    target &&
    target.isConnected &&
    !(target as HTMLButtonElement).disabled &&
    typeof target.focus === 'function'
  ) {
    target.focus();
  } else if (rt.dom?.scrollerEl && typeof rt.dom.scrollerEl.focus === 'function') {
    rt.dom.scrollerEl.focus();
  }
}

export function renderTableEditBannerUi(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  renderTableEditBanner(
    rt.dom.editBannerEl,
    rt.lastEditError,
    Boolean(rt.lastFailedBatch || rt.lastOperationRetry),
    rt.messages,
    {
      onRetry: () => {
        if (rt.lastFailedBatch) {
          restoreOperationFocus(rt);
          void hooks.retryLastFailedEdit();
          return;
        }
        const retryOp = rt.lastOperationRetry;
        const retryOpKind = rt.lastEditOperation;
        rt.lastOperationRetry = null;
        if (retryOp) {
          void retryOp().finally(() => {
            if (!rt.destroyed && !rt.lastEditError && retryOpKind !== 'row-add') {
              restoreOperationFocus(rt);
            }
          });
        }
      },
      onDismiss: () => {
        restoreOperationFocus(rt);
        clearTableOperationErrorState(rt, hooks);
      },
    },
    rt.lastEditErrorRawMessage
  );
}

export function findAdjacentEditableCellForTable(
  rt: TableRuntime,
  rowKey: string,
  columnKey: string,
  move: 'nextCol' | 'prevCol' | 'nextRow' | 'prevRow'
): TableCellCoords | null {
  return findAdjacentEditableTableCell(
    rowKey,
    columnKey,
    move,
    rt.displayRows,
    getTableVisibleColumns(rt),
    rt.options,
    (row, idx) => getTableDisplayRowKey(rt, row, idx)
  );
}

function getTableColumnLabelMap(rt: TableRuntime): Map<string, string> {
  return new Map((rt.columns ?? []).map((c) => [c.key, c.label ?? c.key]));
}

function syncTablePendingEditHistory(rt: TableRuntime): void {
  rt.editHistoryLog?.syncPendingDrafts(getTableDraftChanges(rt), getTableColumnLabelMap(rt));
}

export function configureTableEditHistoryLog(rt: TableRuntime): void {
  rt.editHistoryLog?.configure({
    ...(rt.options.editHistory ?? {}),
    redactedPlaceholder: rt.messages.editHistoryRedactedPlaceholder,
    onChange: (entries) => {
      rt.editHistoryDialog?.update(entries);
      rt.options.onEditHistoryChange?.(entries);
    },
  });
}

export function getTableEditHistoryEntries(rt: TableRuntime): TableEditHistoryEntry[] {
  return rt.editHistoryLog?.getEntries() ?? [];
}

export function closeTableEditHistory(rt: TableRuntime, restoreFocus = true): void {
  const dlg = rt.editHistoryDialog;
  rt.editHistoryDialog = null;
  dlg?.close(restoreFocus);
}

export function jumpToTableEditHistoryCell(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  rowKey: string,
  columnKey: string
): void {
  const idx = rt.displayRows.findIndex(
    (entry) => entry.kind === 'data' && getTableDisplayRowKey(rt, entry.row, entry.dataIndex) === rowKey
  );
  if (idx >= 0) {
    rt.focusedDisplayIndex = idx;
    hooks.ensureRowVisible(idx);
  }
  rt.focusedRowKey = rowKey;
  const visibleCols = getTableVisibleColumns(rt);
  if (visibleCols.some((c) => c.key === columnKey)) {
    const cell = { rowKey, columnKey };
    rt.activeCell = cell;
    rt.rangeAnchor = cell;
    rt.cellRanges = [{ start: cell, end: cell }];
    hooks.ensureColumnVisible(columnKey, visibleCols);
  }
  hooks.renderVisibleRows();
  hooks.updateSelectionSummary();
  rt.dom?.scrollerEl?.focus();
}

export async function undoTableEditHistoryEntry(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  entryId: string
): Promise<boolean> {
  const inverse = rt.editHistoryLog?.getUndoChanges(entryId);
  if (!inverse || inverse.length === 0) return false;
  const ok = await hooks.commitCellChanges(inverse, false);
  if (!ok || rt.destroyed) return false;
  rt.editHistoryLog?.markEntryUndone(entryId);
  hooks.announceStatus?.(rt.messages.editHistoryUndoneAnnouncement);
  return true;
}

export function openTableEditHistory(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  openerEl?: HTMLElement | null
): void {
  closeTableEditHistory(rt, false);
  configureTableEditHistoryLog(rt);
  const restoreTarget =
    openerEl ??
    rt.dom?.controlsEl?.querySelector<HTMLElement>('[data-pt-edit-history-toggle="true"]') ??
    rt.dom?.scrollerEl;
  rt.editHistoryDialog = openEditHistoryDialog({
    rootEl: rt.dom.rootEl,
    entries: getTableEditHistoryEntries(rt),
    messages: rt.messages,
    restoreFocusTo: restoreTarget,
    onJumpToCell: (rk, ck) => jumpToTableEditHistoryCell(rt, hooks, rk, ck),
    onUndoBatch: (entryId) => undoTableEditHistoryEntry(rt, hooks, entryId),
    onClosed: () => {
      rt.editHistoryDialog = null;
    },
  });
}
