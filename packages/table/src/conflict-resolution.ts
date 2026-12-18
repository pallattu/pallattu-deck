import { isRowKeyColumn } from './edit-engine.js';
import { getTableCellValue, getTableRowKey, makeTableCellKey } from './row-model.js';
import type {
  TableColumn,
  TableConflictResolutionChoice,
  TableDraftCellChange,
  TableFieldConflict,
  TableOptions,
  TableRecordConflict,
  TableRow,
  TableRowSaveConflict,
} from './types.js';

export function getTableRowRevision(
  options: Pick<TableOptions, 'rowRevision'>,
  row: TableRow | null | undefined,
  rowKey: string
): string | number | null {
  if (!row || !options.rowRevision) return null;
  const rev =
    typeof options.rowRevision === 'function' ? options.rowRevision(row, rowKey) : row[options.rowRevision];
  if (typeof rev === 'string' || typeof rev === 'number') return rev;
  return null;
}

export function applyRowRevision(
  row: TableRow,
  options: Pick<TableOptions, 'rowRevision' | 'mutateRows'>,
  nextRevision: string | number | null | undefined
): TableRow {
  if (nextRevision === undefined || nextRevision === null || typeof options.rowRevision !== 'string') {
    return row;
  }
  if (row[options.rowRevision] === nextRevision) return row;
  if (options.mutateRows) {
    row[options.rowRevision] = nextRevision;
    return row;
  }
  return { ...row, [options.rowRevision]: nextRevision };
}

function readRowField(row: TableRow, col: TableColumn | undefined, colKey: string): unknown {
  return col ? getTableCellValue(row, col) : row[colKey];
}

export function buildRecordConflicts(params: {
  drafts: TableDraftCellChange[];
  conflicts: TableRowSaveConflict[];
  rows: TableRow[];
  columns: TableColumn[];
  options: TableOptions;
}): TableRecordConflict[] {
  const { drafts, conflicts, rows, columns, options } = params;
  if (conflicts.length === 0) return [];

  const colByKey = new Map(columns.map((c) => [c.key, c]));
  const draftsByRow = new Map<string, TableDraftCellChange[]>();
  for (const d of drafts) {
    const list = draftsByRow.get(d.rowKey) ?? [];
    list.push(d);
    draftsByRow.set(d.rowKey, list);
  }

  const rowByKey = new Map<string, TableRow>();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    rowByKey.set(getTableRowKey(options, r, i), r);
  }

  const out: TableRecordConflict[] = [];
  for (const item of conflicts) {
    const rowDrafts = draftsByRow.get(item.rowKey) ?? [];
    const currentRow = rowByKey.get(item.rowKey) ?? {};
    const draftByCol = new Map(rowDrafts.map((d) => [d.columnKey, d]));
    const firstBase = rowDrafts.find((d) => d.baseRevision !== undefined)?.baseRevision;
    const baseRevision =
      firstBase !== undefined ? firstBase : getTableRowRevision(options, currentRow, item.rowKey);
    const latestRow = item.deleted ? null : (item.latestRow ?? null);
    const latestRevision =
      item.latestRevision !== undefined
        ? item.latestRevision
        : latestRow
          ? getTableRowRevision(options, latestRow, item.rowKey)
          : null;

    const fields: TableFieldConflict[] = [];
    if (item.deleted) {
      for (const d of rowDrafts) {
        const col = colByKey.get(d.columnKey);
        fields.push({
          columnKey: d.columnKey,
          columnLabel: col?.label ?? d.columnKey,
          kind: 'deleted',
          originalValue: d.originalValue,
          localValue: d.draftValue,
          latestValue: undefined,
          choice: 'accept-latest',
        });
      }
      out.push({
        rowKey: item.rowKey,
        baseRevision: baseRevision ?? null,
        latestRevision: null,
        deleted: true,
        deletedAction: 'discard',
        message: item.message ?? null,
        latestRow: null,
        fields,
      });
      continue;
    }

    const fieldKeys = new Set<string>(rowDrafts.map((d) => d.columnKey));
    if (latestRow) {
      for (const col of columns) {
        if (isRowKeyColumn(options, col.key)) continue;
        if (typeof options.rowRevision === 'string' && col.key === options.rowRevision) continue;
        const curVal = readRowField(currentRow, col, col.key);
        const srvVal = readRowField(latestRow, col, col.key);
        if (!Object.is(curVal, srvVal)) {
          fieldKeys.add(col.key);
        }
      }
      for (const key of Object.keys(latestRow)) {
        if (isRowKeyColumn(options, key)) continue;
        if (typeof options.rowRevision === 'string' && key === options.rowRevision) continue;
        if (fieldKeys.has(key)) continue;
        if (!Object.is(currentRow[key], latestRow[key])) {
          fieldKeys.add(key);
        }
      }
    }

    for (const colKey of fieldKeys) {
      const col = colByKey.get(colKey);
      const colLabel = col?.label ?? colKey;
      const draft = draftByCol.get(colKey);
      const currentVal = readRowField(currentRow, col, colKey);
      const latestVal = latestRow ? readRowField(latestRow, col, colKey) : currentVal;

      if (draft) {
        if (!latestRow || Object.is(draft.originalValue, latestVal)) {
          fields.push({
            columnKey: colKey,
            columnLabel: colLabel,
            kind: 'disjoint-local',
            originalValue: draft.originalValue,
            localValue: draft.draftValue,
            latestValue: latestVal,
            choice: 'keep-local',
          });
        } else if (Object.is(draft.draftValue, latestVal)) {
          fields.push({
            columnKey: colKey,
            columnLabel: colLabel,
            kind: 'disjoint-remote',
            originalValue: draft.originalValue,
            localValue: draft.draftValue,
            latestValue: latestVal,
            choice: 'accept-latest',
          });
        } else {
          fields.push({
            columnKey: colKey,
            columnLabel: colLabel,
            kind: 'same-field',
            originalValue: draft.originalValue,
            localValue: draft.draftValue,
            latestValue: latestVal,
            choice: 'accept-latest',
          });
        }
      } else {
        fields.push({
          columnKey: colKey,
          columnLabel: colLabel,
          kind: 'disjoint-remote',
          originalValue: currentVal,
          localValue: currentVal,
          latestValue: latestVal,
          choice: 'accept-latest',
        });
      }
    }

    out.push({
      rowKey: item.rowKey,
      baseRevision: baseRevision ?? null,
      latestRevision: latestRevision ?? null,
      deleted: false,
      deletedAction: 'discard',
      message: item.message ?? null,
      latestRow,
      fields,
    });
  }

  return out;
}

export function applyConflictResolutions(params: {
  recordConflicts: TableRecordConflict[];
  resolutions?: Record<string, TableConflictResolutionChoice>;
  rows: TableRow[];
  draftChanges: Map<string, TableDraftCellChange>;
  draftRevisions?: Map<string, number>;
  nextRevision?: () => number;
  options: TableOptions;
}): {
  nextRows: TableRow[];
  retriedRowKeys: string[];
  removedRowKeys: string[];
  hasRemainingDrafts: boolean;
} {
  const { recordConflicts, resolutions, rows, draftChanges, draftRevisions, nextRevision, options } = params;
  const conflictByRowKey = new Map(recordConflicts.map((c) => [c.rowKey, c]));
  const retriedRowKeys: string[] = [];
  const removedRowKeys: string[] = [];
  const removedSet = new Set<string>();

  for (const conflict of recordConflicts) {
    const override = resolutions?.[conflict.rowKey];
    if (conflict.deleted) {
      const action = override?.deletedAction ?? conflict.deletedAction;
      if (action === 'discard') {
        removedSet.add(conflict.rowKey);
        removedRowKeys.push(conflict.rowKey);
        for (const f of conflict.fields) {
          const ck = makeTableCellKey(conflict.rowKey, f.columnKey);
          draftChanges.delete(ck);
          draftRevisions?.delete(ck);
        }
      } else {
        let keptAny = false;
        for (const f of conflict.fields) {
          const ck = makeTableCellKey(conflict.rowKey, f.columnKey);
          const draft = draftChanges.get(ck);
          if (!draft) continue;
          const fieldChoice = override?.fields?.[f.columnKey] ?? 'keep-local';
          if (fieldChoice === 'accept-latest') {
            draftChanges.delete(ck);
            draftRevisions?.delete(ck);
          } else {
            draft.baseRevision = null;
            draft.saveError = null;
            if (draftRevisions && nextRevision) draftRevisions.set(ck, nextRevision());
            keptAny = true;
          }
        }
        if (keptAny) retriedRowKeys.push(conflict.rowKey);
      }
      continue;
    }

    let keptForRetry = false;
    for (const f of conflict.fields) {
      const ck = makeTableCellKey(conflict.rowKey, f.columnKey);
      const draft = draftChanges.get(ck);
      if (!draft) continue;
      const choice = override?.fields?.[f.columnKey] ?? f.choice;
      if (choice === 'accept-latest') {
        draftChanges.delete(ck);
        draftRevisions?.delete(ck);
      } else {
        draft.originalValue = f.latestValue;
        draft.baseRevision = conflict.latestRevision;
        draft.saveError = null;
        if (Object.is(draft.draftValue, draft.originalValue)) {
          draftChanges.delete(ck);
          draftRevisions?.delete(ck);
        } else {
          if (draftRevisions && nextRevision) draftRevisions.set(ck, nextRevision());
          keptForRetry = true;
        }
      }
    }
    if (keptForRetry) retriedRowKeys.push(conflict.rowKey);
  }

  const nextRows: TableRow[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const rk = getTableRowKey(options, row, i);
    if (removedSet.has(rk)) continue;
    const conflict = conflictByRowKey.get(rk);
    if (!conflict || conflict.deleted) {
      nextRows.push(row);
      continue;
    }

    let updated = options.mutateRows ? row : { ...row };
    if (conflict.latestRow) {
      if (options.mutateRows) {
        Object.assign(updated, conflict.latestRow);
      } else {
        updated = { ...updated, ...conflict.latestRow };
      }
    }
    updated = applyRowRevision(updated, options, conflict.latestRevision);
    nextRows.push(updated);
  }

  return {
    nextRows,
    retriedRowKeys,
    removedRowKeys,
    hasRemainingDrafts: draftChanges.size > 0,
  };
}
