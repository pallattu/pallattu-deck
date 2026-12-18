import {
  applyChangesToRows,
  isColumnEditable,
  resolveEditorType,
} from './edit-engine.js';
import { getTableCellValue, makeTableCellKey } from './row-model.js';
import type {
  TableCellChange,
  TableCellCoords,
  TableColumn,
  TableDraftCellChange,
  TableOperationFailureReason,
  TableOptions,
  TableRow,
} from './types.js';

/** Classifies an operation failure reason and retryability while preserving plain error text. */
export function classifyTableOperationError(
  err: unknown,
  fallbackReason: TableOperationFailureReason = 'rejected'
): { reason: TableOperationFailureReason; message: string; retryable: boolean } {
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const errName = err instanceof Error ? err.name : '';
  if (fallbackReason === 'clipboard-denied') {
    return {
      reason: 'clipboard-denied',
      message: rawMessage,
      retryable: true,
    };
  }
  if (fallbackReason === 'validation') {
    return { reason: 'validation', message: rawMessage, retryable: false };
  }
  if (fallbackReason === 'cancelled') {
    return { reason: 'cancelled', message: rawMessage, retryable: false };
  }
  if (
    errName === 'AbortError' ||
    errName === 'NetworkError' ||
    (err instanceof TypeError && /fetch|network/i.test(rawMessage)) ||
    /\b(network|timeout|timed out|offline|failed to fetch|econnrefused|econnreset|502|503|504)\b/i.test(
      rawMessage
    )
  ) {
    return { reason: 'network', message: rawMessage, retryable: true };
  }
  return {
    reason: fallbackReason,
    message: rawMessage,
    retryable: fallbackReason === 'rejected',
  };
}

export interface CellCommitTrack {
  acceptedValue: unknown;
  acceptedCommitId: number;
  pending: Array<{ commitId: number; nextValue: unknown }>;
}

/** Returns the latest pending or committed value for a tracked cell commit. */
export function resolveEffectiveTrackedValue(track: CellCommitTrack): unknown {
  for (let i = track.pending.length - 1; i >= 0; i--) {
    const entry = track.pending[i]!;
    if (entry.commitId > track.acceptedCommitId) {
      return entry.nextValue;
    }
  }
  return track.acceptedValue;
}

/** Rolls back a rejected commit batch against newer optimistic commits without clobbering them. */
export function reconcileRejectedCommitBatch(
  changes: TableCellChange[],
  commitId: number,
  cellCommitTracks: Map<string, CellCommitTrack>,
  rows: TableRow[],
  options: TableOptions,
  colByKey: Map<string, TableColumn>,
  findRow: (rowKey: string) => { row: TableRow; index: number } | null
): TableRow[] {
  const reconciliationChanges: TableCellChange[] = [];
  for (const ch of changes) {
    const key = makeTableCellKey(ch.rowKey, ch.columnKey);
    const track = cellCommitTracks.get(key);
    if (!track) continue;
    track.pending = track.pending.filter((p) => p.commitId !== commitId);
    const desiredValue = resolveEffectiveTrackedValue(track);
    if (track.pending.length === 0) {
      cellCommitTracks.delete(key);
    }
    const currentEntry = findRow(ch.rowKey);
    const col = colByKey.get(ch.columnKey);
    const currentVal = currentEntry
      ? (col ? getTableCellValue(currentEntry.row, col) : currentEntry.row[ch.columnKey])
      : ch.nextValue;
    if (currentVal !== desiredValue) {
      reconciliationChanges.push({
        ...ch,
        previousValue: currentVal,
        nextValue: desiredValue,
      });
    }
  }
  if (reconciliationChanges.length === 0) return rows;
  return applyChangesToRows(
    rows,
    options,
    reconciliationChanges,
    Boolean(options.mutateRows),
    colByKey
  );
}

/** Collects clear-value changes (or batch drafts) for editable cells in the selected range. */
export function collectClearedCellChanges(
  coords: TableCellCoords[],
  columns: TableColumn[],
  options: TableOptions,
  findRow: (rowKey: string) => { row: TableRow; index: number } | null,
  stageDraft: (rowKey: string, columnKey: string, nextValue: unknown) => void,
  draftChanges?: ReadonlyMap<string, TableDraftCellChange>
): TableCellChange[] {
  const colByKey = new Map(columns.map((c) => [c.key, c]));
  const changes: TableCellChange[] = [];
  for (const c of coords) {
    const col = colByKey.get(c.columnKey);
    const entry = findRow(c.rowKey);
    if (!col || !entry || !isColumnEditable(options, col, entry.row)) continue;
    const draft = draftChanges?.get(makeTableCellKey(c.rowKey, col.key));
    const curVal = draft ? draft.draftValue : getTableCellValue(entry.row, col);
    const editorType = resolveEditorType(col, curVal);
    const nextVal =
      editorType === 'number'
        ? null
        : editorType === 'boolean'
          ? false
          : editorType === 'multiselect'
            ? []
            : '';
    if (
      curVal === nextVal ||
      (curVal === null && nextVal === '') ||
      (curVal === undefined && nextVal === '')
    ) {
      continue;
    }
    if (options.editMode !== 'batch') {
      const err = col.validate?.(nextVal, {
        value: nextVal,
        row: entry.row,
        rowKey: c.rowKey,
        column: col,
        rowIndex: entry.index,
      });
      if (err) continue;
    }
    if (options.editMode === 'batch') {
      stageDraft(c.rowKey, c.columnKey, nextVal);
    } else {
      changes.push({
        rowKey: c.rowKey,
        columnKey: c.columnKey,
        previousValue: curVal,
        nextValue: nextVal,
        row: entry.row,
      });
    }
  }
  return changes;
}
