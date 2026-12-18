import { EditHistoryStack, applyChangesToRows, findIdentityMutatingRowKey } from './edit-engine.js';
import type { ResolvedTableMessages } from './messages.js';
import { createDefaultNewRow } from './row-editing.js';
import { getTableCellValue, getTableRowKey, makeTableCellKey } from './row-model.js';
import {
  reconcileRejectedCommitBatch,
  resolveEffectiveTrackedValue,
  type CellCommitTrack,
} from './table-editing-helpers.js';
import type {
  TableCellChange,
  TableCellCoords,
  TableColumn,
  TableOptions,
  TableRow,
} from './types.js';

export interface TableRowMutationDeps {
  getOptions: () => TableOptions;
  getColumns: () => TableColumn[];
  getMessages: () => ResolvedTableMessages;
  hasRemoteModel: () => boolean;
  isPivotActive: () => boolean;
  isDestroyed?: () => boolean;
  getDataEpoch?: () => number;
  setRows: (rows: TableRow[]) => void;
  applyLocalRows?: (rows: TableRow[], deletedRowKeys?: ReadonlySet<string>) => void;
  getVisibleColumns: () => TableColumn[];
  setFocusedRowKey: (key: string | null) => void;
  setCellRange: (anchor: TableCellCoords, focus: TableCellCoords) => void;
  setRowActionStatus: (text: string) => void;
  reportRowMutationError?: (message: string) => void;
  startRowEdit: (rowKey: string) => boolean;
  getSelectedRowKeys: () => string[];
  deleteRowSelectionsAndPins: (keys: string[], clearAllMatching?: boolean) => void;
  clearFocusedIfInSet: (keySet: Set<string>) => void;
  formatCount: (count: number) => string;
  emitSelectionChange: () => void;
}

export interface TableCellCommitDeps {
  getOptions: () => TableOptions;
  setOptions: (next: TableOptions) => void;
  getColumns: () => TableColumn[];
  getMessages: () => ResolvedTableMessages;
  hasRemoteModel?: () => boolean;
  isDestroyed: () => boolean;
  getDataEpoch: () => number;
  nextCommitSeq: () => number;
  getCellCommitTracks: () => Map<string, CellCommitTrack>;
  getEditHistory: () => EditHistoryStack;
  clearEditingCell: () => void;
  clearEditBanner: () => void;
  setLastFailedEdit: (batch: TableCellChange[] | null, errorMsg: string | null) => void;
  findDataRowByKey: (rowKey: string) => { row: TableRow; index: number } | null;
  recomputeAndRender: () => void;
  renderEditBanner: () => void;
  updateSelectionSummary: () => void;
}

/** Appends a local row with optional host confirmation and row-edit activation. */
export async function executeTableRowAdd(
  row: TableRow | undefined,
  deps: TableRowMutationDeps
): Promise<TableRow | null> {
  if (deps.isDestroyed?.() || deps.hasRemoteModel() || deps.isPivotActive()) return null;
  const opts = deps.getOptions();
  const epoch = deps.getDataEpoch?.() ?? 0;
  const nextRow = row ? { ...row } : createDefaultNewRow(deps.getColumns(), opts.rows, opts);
  const candidateKey = getTableRowKey(opts, nextRow, opts.rows.length);
  if (opts.rows.some((r, idx) => getTableRowKey(opts, r, idx) === candidateKey)) {
    const msg = deps.getMessages().duplicateRowKey(candidateKey);
    deps.setRowActionStatus(msg);
    deps.reportRowMutationError?.(msg);
    return null;
  }
  if (opts.onRowAdd) {
    try {
      const allowed = await opts.onRowAdd(nextRow);
      if (allowed === false) return null;
    } catch {
      return null;
    }
  }
  if (
    deps.isDestroyed?.() ||
    (deps.getDataEpoch && deps.getDataEpoch() !== epoch) ||
    deps.hasRemoteModel() ||
    deps.isPivotActive()
  ) {
    return null;
  }
  const latestOpts = deps.getOptions();
  const rowKey = getTableRowKey(latestOpts, nextRow, latestOpts.rows.length);
  if (latestOpts.rows.some((r, idx) => getTableRowKey(latestOpts, r, idx) === rowKey)) {
    const msg = deps.getMessages().duplicateRowKey(rowKey);
    deps.setRowActionStatus(msg);
    deps.reportRowMutationError?.(msg);
    return null;
  }
  const nextRows = [...latestOpts.rows, nextRow];
  if (deps.applyLocalRows) deps.applyLocalRows(nextRows);
  else deps.setRows(nextRows);
  deps.setFocusedRowKey(rowKey);
  const firstVisible = deps.getVisibleColumns()[0]?.key;
  if (firstVisible) {
    deps.setCellRange({ rowKey, columnKey: firstVisible }, { rowKey, columnKey: firstVisible });
  }
  deps.setRowActionStatus(deps.getMessages().rowAdded);
  if (deps.getOptions().editMode === 'row') {
    deps.startRowEdit(rowKey);
  }
  return nextRow;
}

/** Deletes target or currently selected local rows with optional host confirmation. */
export async function executeTableRowDelete(
  rowKeys: string[] | undefined,
  deps: TableRowMutationDeps
): Promise<number> {
  if (deps.isDestroyed?.() || deps.hasRemoteModel() || deps.isPivotActive()) return 0;
  const keys = rowKeys ?? deps.getSelectedRowKeys();
  if (keys.length === 0) return 0;
  const keySet = new Set(keys);
  const targetRows: TableRow[] = [];
  const confirmedKeys: string[] = [];
  const opts = deps.getOptions();
  const epoch = deps.getDataEpoch?.() ?? 0;
  opts.rows.forEach((row, idx) => {
    const rk = getTableRowKey(opts, row, idx);
    if (keySet.has(rk)) {
      targetRows.push(row);
      confirmedKeys.push(rk);
    }
  });
  if (targetRows.length === 0) return 0;
  if (opts.onRowDelete) {
    try {
      const allowed = await opts.onRowDelete(targetRows, confirmedKeys);
      if (allowed === false) return 0;
    } catch {
      return 0;
    }
  }
  if (
    deps.isDestroyed?.() ||
    (deps.getDataEpoch && deps.getDataEpoch() !== epoch) ||
    deps.hasRemoteModel() ||
    deps.isPivotActive()
  ) {
    return 0;
  }
  const confirmedKeySet = new Set(confirmedKeys);
  const latestOpts = deps.getOptions();
  const remaining: TableRow[] = [];
  const removedKeys: string[] = [];
  latestOpts.rows.forEach((row, idx) => {
    const rk = getTableRowKey(latestOpts, row, idx);
    if (confirmedKeySet.has(rk)) {
      removedKeys.push(rk);
    } else {
      remaining.push(row);
    }
  });
  if (removedKeys.length === 0) return 0;
  const removedKeySet = new Set(removedKeys);
  deps.deleteRowSelectionsAndPins(removedKeys, rowKeys === undefined);
  deps.clearFocusedIfInSet(removedKeySet);
  if (deps.applyLocalRows) deps.applyLocalRows(remaining, removedKeySet);
  else deps.setRows(remaining);
  deps.setRowActionStatus(
    deps.getMessages().rowsDeleted(deps.formatCount(removedKeys.length))
  );
  deps.emitSelectionChange();
  return removedKeys.length;
}

/** Applies a batch of cell edits optimistically with async host validation and rollback recovery. */
export async function executeTableCellCommitBatch(
  changes: TableCellChange[],
  recordHistory: boolean,
  deps: TableCellCommitDeps
): Promise<boolean> {
  if (changes.length === 0 || deps.isDestroyed()) return true;
  const initialOptions = deps.getOptions();
  if (deps.hasRemoteModel?.()) {
    const error = new Error(deps.getMessages().remoteEditingUnsupported);
    deps.setLastFailedEdit(null, error.message);
    deps.clearEditingCell();
    deps.renderEditBanner();
    initialOptions.onEditError?.(error, changes);
    return false;
  }
  const commitId = deps.nextCommitSeq();
  const epoch = deps.getDataEpoch();
  const mutate = Boolean(initialOptions.mutateRows);
  const tracks = deps.getCellCommitTracks();
  const colByKey = new Map(deps.getColumns().map((c) => [c.key, c]));

  const missingKeys: string[] = [];
  const seenMissing = new Set<string>();
  for (const ch of changes) {
    if (!deps.findDataRowByKey(ch.rowKey) && !seenMissing.has(ch.rowKey)) {
      seenMissing.add(ch.rowKey);
      missingKeys.push(ch.rowKey);
    }
  }
  if (missingKeys.length > 0) {
    const error = new Error(deps.getMessages().missingEditTargets(missingKeys));
    deps.setLastFailedEdit(null, error.message);
    deps.clearEditingCell();
    deps.renderEditBanner();
    initialOptions.onEditError?.(error, changes);
    return false;
  }

  const mutatedKey = findIdentityMutatingRowKey(initialOptions.rows, initialOptions, changes, colByKey);
  if (mutatedKey !== null) {
    const error = new Error(deps.getMessages().rowKeyEditNotSupported(mutatedKey));
    deps.setLastFailedEdit(null, error.message);
    deps.clearEditingCell();
    deps.renderEditBanner();
    initialOptions.onEditError?.(error, changes);
    return false;
  }

  for (const ch of changes) {
    const key = makeTableCellKey(ch.rowKey, ch.columnKey);
    let track = tracks.get(key);
    if (!track) {
      const currentEntry = deps.findDataRowByKey(ch.rowKey);
      const col = colByKey.get(ch.columnKey);
      const currentVal = currentEntry
        ? (col ? getTableCellValue(currentEntry.row, col) : currentEntry.row[ch.columnKey])
        : ch.previousValue;
      track = {
        acceptedValue: currentVal,
        acceptedCommitId: 0,
        pending: [],
      };
      tracks.set(key, track);
    }
    track.pending.push({ commitId, nextValue: ch.nextValue });
  }

  const nextRows = applyChangesToRows(initialOptions.rows, initialOptions, changes, mutate, colByKey);

  deps.setOptions({ ...initialOptions, rows: nextRows });
  deps.clearEditingCell();
  deps.clearEditBanner();
  deps.recomputeAndRender();

  if (initialOptions.onBeforeEditCommit) {
    try {
      const allowed = await initialOptions.onBeforeEditCommit(changes);
      if (deps.isDestroyed() || epoch !== deps.getDataEpoch()) {
        return false;
      }
      if (allowed === false) {
        throw new Error(deps.getMessages().editRejected);
      }
    } catch (err) {
      if (deps.isDestroyed() || epoch !== deps.getDataEpoch()) {
        return false;
      }
      const error = err instanceof Error ? err : new Error(String(err));
      const liveOptions = deps.getOptions();
      const rolledBack = reconcileRejectedCommitBatch(
        changes,
        commitId,
        tracks,
        liveOptions.rows,
        liveOptions,
        colByKey,
        (rk) => deps.findDataRowByKey(rk)
      );
      if (rolledBack !== liveOptions.rows) {
        deps.setOptions({ ...liveOptions, rows: rolledBack });
      }
      deps.setLastFailedEdit(changes, error.message);
      deps.recomputeAndRender();
      deps.renderEditBanner();
      liveOptions.onEditError?.(error, changes);
      return false;
    }
  }

  if (deps.isDestroyed() || epoch !== deps.getDataEpoch()) {
    return false;
  }

  const acceptedChanges: TableCellChange[] = [];
  const displayUpdates: TableCellChange[] = [];

  for (const ch of changes) {
    const key = makeTableCellKey(ch.rowKey, ch.columnKey);
    const track = tracks.get(key);
    if (!track) {
      continue;
    }
    const currentEntry = deps.findDataRowByKey(ch.rowKey);
    if (!currentEntry) {
      tracks.delete(key);
      continue;
    }
    track.pending = track.pending.filter((p) => p.commitId !== commitId);
    if (commitId > track.acceptedCommitId) {
      const prevAccepted = track.acceptedValue;
      track.acceptedValue = ch.nextValue;
      track.acceptedCommitId = commitId;
      acceptedChanges.push({
        ...ch,
        previousValue: prevAccepted,
        nextValue: ch.nextValue,
      });
    }
    const desiredValue = resolveEffectiveTrackedValue(track);
    if (track.pending.length === 0) {
      tracks.delete(key);
    }
    const col = colByKey.get(ch.columnKey);
    const currentVal = col ? getTableCellValue(currentEntry.row, col) : currentEntry.row[ch.columnKey];
    if (currentVal !== desiredValue) {
      displayUpdates.push({
        ...ch,
        previousValue: currentVal,
        nextValue: desiredValue,
      });
    }
  }

  if (displayUpdates.length > 0) {
    const liveOptions = deps.getOptions();
    deps.setOptions({
      ...liveOptions,
      rows: applyChangesToRows(liveOptions.rows, liveOptions, displayUpdates, mutate, colByKey),
    });
    deps.recomputeAndRender();
  }

  deps.setLastFailedEdit(null, null);
  if (recordHistory && acceptedChanges.length > 0) {
    deps.getEditHistory().push(acceptedChanges);
  }
  if (acceptedChanges.length > 0) {
    deps.getOptions().onCellEdit?.(acceptedChanges);
  }
  deps.updateSelectionSummary();
  return true;
}
