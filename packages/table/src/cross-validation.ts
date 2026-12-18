import { applyChangesToRows } from './edit-engine.js';
import { getTableCellValue, getTableRowKey } from './row-model.js';
import type {
  TableBatchValidationResult,
  TableCellChange,
  TableColumn,
  TableDraftCellChange,
  TableOptions,
  TableRow,
  TableRowValidationResult,
  TableValidationError,
} from './types.js';

export interface CrossValidationRowOverlay {
  rowKey: string;
  draftValues: ReadonlyMap<string, unknown>;
}

export interface ProposedRowsSnapshot {
  proposedRows: TableRow[];
  proposedRowsByKey: Record<string, TableRow>;
  originalRowsByKey: Record<string, TableRow>;
  affectedRowKeys: string[];
  changedColumnsByRow: Map<string, string[]>;
}

/**
 * Builds an immutable copy-on-write snapshot of table rows overlaying staged drafts
 * and/or an active row-edit session so cross-validation never mutates source rows.
 */
export function buildProposedRowsSnapshot(
  rows: TableRow[],
  options: TableOptions,
  columns: TableColumn[],
  draftChanges: ReadonlyMap<string, TableDraftCellChange>,
  rowEditOverlay?: CrossValidationRowOverlay | null
): ProposedRowsSnapshot {
  const colByKey = new Map(columns.map((c) => [c.key, c]));
  const changesByRow = new Map<string, TableCellChange[]>();
  const changedColumnsByRow = new Map<string, string[]>();

  const originalRowsByKey: Record<string, TableRow> = {};
  const rowIndexByKey = new Map<string, number>();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    const rk = getTableRowKey(options, r, i);
    originalRowsByKey[rk] = r;
    rowIndexByKey.set(rk, i);
  }

  for (const draft of draftChanges.values()) {
    const orig = originalRowsByKey[draft.rowKey];
    if (!orig) continue;
    const list = changesByRow.get(draft.rowKey) ?? [];
    list.push({
      rowKey: draft.rowKey,
      columnKey: draft.columnKey,
      previousValue: draft.originalValue,
      nextValue: draft.draftValue,
      row: orig,
    });
    changesByRow.set(draft.rowKey, list);
    const cols = changedColumnsByRow.get(draft.rowKey) ?? [];
    if (!cols.includes(draft.columnKey)) cols.push(draft.columnKey);
    changedColumnsByRow.set(draft.rowKey, cols);
  }

  if (rowEditOverlay) {
    const orig = originalRowsByKey[rowEditOverlay.rowKey];
    if (orig) {
      const list = changesByRow.get(rowEditOverlay.rowKey) ?? [];
      const cols = changedColumnsByRow.get(rowEditOverlay.rowKey) ?? [];
      for (const [ck, nextVal] of rowEditOverlay.draftValues.entries()) {
        const col = colByKey.get(ck);
        const origVal = col ? getTableCellValue(orig, col) : orig[ck];
        if (!Object.is(origVal, nextVal)) {
          const existingIdx = list.findIndex((c) => c.columnKey === ck);
          const change: TableCellChange = {
            rowKey: rowEditOverlay.rowKey,
            columnKey: ck,
            previousValue: origVal,
            nextValue: nextVal,
            row: orig,
          };
          if (existingIdx >= 0) list[existingIdx] = change;
          else list.push(change);
          if (!cols.includes(ck)) cols.push(ck);
        }
      }
      if (list.length > 0) changesByRow.set(rowEditOverlay.rowKey, list);
      if (cols.length > 0) changedColumnsByRow.set(rowEditOverlay.rowKey, cols);
    }
  }

  const flatChanges: TableCellChange[] = [];
  for (const list of changesByRow.values()) {
    flatChanges.push(...list);
  }
  const proposedRows =
    flatChanges.length > 0
      ? applyChangesToRows(rows, options, flatChanges, false, colByKey)
      : [...rows];

  const proposedRowsByKey: Record<string, TableRow> = {};
  for (let i = 0; i < proposedRows.length; i++) {
    const r = proposedRows[i]!;
    proposedRowsByKey[getTableRowKey(options, r, i)] = r;
  }

  return {
    proposedRows,
    proposedRowsByKey,
    originalRowsByKey,
    affectedRowKeys: Array.from(changedColumnsByRow.keys()),
    changedColumnsByRow,
  };
}

export function normalizeRowValidationErrors(
  rowKey: string,
  result: TableRowValidationResult
): TableValidationError[] {
  if (!result) return [];
  const out: TableValidationError[] = [];
  if (Array.isArray(result)) {
    for (const item of result) {
      if (item && typeof item.message === 'string' && item.message.length > 0) {
        out.push({
          rowKey: item.rowKey || rowKey,
          columnKey: item.columnKey,
          message: item.message,
        });
      }
    }
    return out;
  }
  for (const [columnKey, message] of Object.entries(result)) {
    if (typeof message === 'string' && message.length > 0) {
      out.push({ rowKey, columnKey, message });
    }
  }
  return out;
}

export function normalizeBatchValidationErrors(
  result: TableBatchValidationResult
): TableValidationError[] {
  if (!result) return [];
  const out: TableValidationError[] = [];
  if (Array.isArray(result)) {
    for (const item of result) {
      if (item && typeof item.message === 'string' && item.message.length > 0) {
        out.push({ rowKey: item.rowKey, columnKey: item.columnKey, message: item.message });
      }
    }
    return out;
  }
  for (const [rowKey, fields] of Object.entries(result)) {
    if (!fields) continue;
    for (const [columnKey, message] of Object.entries(fields)) {
      if (typeof message === 'string' && message.length > 0) {
        out.push({ rowKey, columnKey, message });
      }
    }
  }
  return out;
}

export async function runCrossValidation(params: {
  rows: TableRow[];
  options: TableOptions;
  columns: TableColumn[];
  draftChanges: ReadonlyMap<string, TableDraftCellChange>;
  rowEditOverlay?: CrossValidationRowOverlay | null;
  signal: AbortSignal;
}): Promise<TableValidationError[]> {
  const { rows, options, columns, draftChanges, rowEditOverlay, signal } = params;
  if (!options.validateRow && !options.validateBatch) return [];

  const snapshot = buildProposedRowsSnapshot(rows, options, columns, draftChanges, rowEditOverlay);
  const targetKeys =
    rowEditOverlay && !snapshot.affectedRowKeys.includes(rowEditOverlay.rowKey)
      ? [rowEditOverlay.rowKey, ...snapshot.affectedRowKeys]
      : snapshot.affectedRowKeys;

  const collected = new Map<string, TableValidationError>();
  const addError = (err: TableValidationError) => {
    const key = `${err.rowKey}\u0000${err.columnKey}`;
    if (!collected.has(key)) collected.set(key, err);
  };

  if (options.validateRow) {
    for (const rk of targetKeys) {
      if (signal.aborted) return [];
      const proposedRow = snapshot.proposedRowsByKey[rk];
      const originalRow = snapshot.originalRowsByKey[rk];
      if (!proposedRow || !originalRow) continue;
      const res = await options.validateRow({
        rowKey: rk,
        proposedRow,
        originalRow,
        proposedRows: snapshot.proposedRows,
        changedColumns: snapshot.changedColumnsByRow.get(rk) ?? [],
        signal,
      });
      if (signal.aborted) return [];
      for (const err of normalizeRowValidationErrors(rk, res)) {
        addError(err);
      }
    }
  }

  if (options.validateBatch && targetKeys.length > 0) {
    if (signal.aborted) return [];
    const draftSnapshot = Array.from(draftChanges.values()).map((d) => ({ ...d }));
    const res = await options.validateBatch({
      drafts: draftSnapshot,
      proposedRows: snapshot.proposedRows,
      proposedRowsByKey: snapshot.proposedRowsByKey,
      signal,
    });
    if (signal.aborted) return [];
    for (const err of normalizeBatchValidationErrors(res)) {
      addError(err);
    }
  }

  return Array.from(collected.values());
}
