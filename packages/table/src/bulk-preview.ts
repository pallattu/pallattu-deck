import {
  coerceFillValueForColumn,
  getEffectiveCellValue,
  resolveSelectedCellRange,
} from './cell-range.js';
import {
  isColumnEditable,
  isRowKeyColumn,
  parseTsvClipboard,
  parseValueForColumn,
} from './edit-engine.js';
import { computeFillSeriesValues } from './fill-series.js';
import { defaultTableMessages, type ResolvedTableMessages } from './messages.js';
import { getTableRowKey, makeTableCellKey, type DisplayRow } from './row-model.js';
import type {
  TableBulkChangeItem,
  TableBulkChangeKind,
  TableBulkChangePreview,
  TableBulkEditPreviewOptions,
  TableCellChange,
  TableCellCoords,
  TableCellRange,
  TableColumn,
  TableDraftCellChange,
  TableOptions,
  TableRow,
} from './types.js';

type FindDataRowByKey = (rowKey: string) => { row: TableRow; index: number } | null;

export interface ResolvedBulkPreviewConfig {
  enabled: boolean;
  minCells: number;
  previewOnIssues: boolean;
}

export function normalizeBulkPreviewConfig(
  opt?: boolean | TableBulkEditPreviewOptions
): ResolvedBulkPreviewConfig {
  if (!opt) return { enabled: false, minCells: Infinity, previewOnIssues: false };
  if (opt === true) return { enabled: true, minCells: 2, previewOnIssues: true };
  return {
    enabled: opt.enabled !== false,
    minCells: Math.max(1, opt.minCells ?? 2),
    previewOnIssues: opt.previewOnIssues !== false,
  };
}

export function shouldOpenBulkPreview(
  preview: TableBulkChangePreview,
  opt?: boolean | TableBulkEditPreviewOptions
): boolean {
  const cfg = normalizeBulkPreviewConfig(opt);
  if (!cfg.enabled || preview.items.length === 0) return false;
  if (preview.items.length >= cfg.minCells) return true;
  if (cfg.previewOnIssues && (preview.invalidCount > 0 || preview.skippedReadOnlyCount > 0)) {
    return true;
  }
  return false;
}

export function recomputeBulkPreviewCounts(
  kind: TableBulkChangeKind,
  items: TableBulkChangeItem[]
): TableBulkChangePreview {
  const affectedSet = new Set<string>();
  const invalidRowSet = new Set<string>();
  const rowHasValid = new Set<string>();
  let validCount = 0;
  let invalidCount = 0;
  let skippedReadOnlyCount = 0;

  for (const item of items) {
    affectedSet.add(item.rowKey);
    if (item.status === 'valid') {
      validCount += 1;
      rowHasValid.add(item.rowKey);
    } else if (item.status === 'invalid') {
      invalidCount += 1;
      invalidRowSet.add(item.rowKey);
    } else {
      skippedReadOnlyCount += 1;
    }
  }

  const affectedRowKeys = Array.from(affectedSet);
  const invalidRowKeys = affectedRowKeys.filter((rk) => invalidRowSet.has(rk));
  const validRowKeys = affectedRowKeys.filter((rk) => !invalidRowSet.has(rk) && rowHasValid.has(rk));

  return {
    kind,
    items,
    affectedRowKeys,
    validCount,
    invalidCount,
    skippedReadOnlyCount,
    validRowKeys,
    invalidRowKeys,
  };
}

function makePreviewItemId(rowKey: string, columnKey: string, idx: number): string {
  return `${idx}:${rowKey}::${columnKey}`;
}

function evaluateCandidateItem(params: {
  id: string;
  rowKey: string;
  rowIndex: number;
  row: TableRow;
  column: TableColumn;
  oldValue: unknown;
  proposed: { ok: true; value: unknown } | { ok: false; error: string };
  rawInput?: string;
  options: TableOptions;
  messages: ResolvedTableMessages;
  allowSameValue?: boolean;
}): TableBulkChangeItem | null {
  const { id, rowKey, rowIndex, row, column, oldValue, proposed, rawInput, options, messages, allowSameValue } =
    params;
  const columnLabel = column.label ?? column.key;

  if (!isColumnEditable(options, column, row)) {
    const unchanged = proposed.ok && Object.is(oldValue, proposed.value);
    if (unchanged && !allowSameValue) return null;
    return {
      id,
      rowKey,
      rowIndex,
      columnKey: column.key,
      columnLabel,
      oldValue,
      proposedValue: proposed.ok ? proposed.value : rawInput ?? '',
      rawInput,
      status: 'skipped-readonly',
      error: messages.bulkPreviewStatusReadOnly,
      row,
    };
  }

  if (isRowKeyColumn(options, column.key)) {
    return {
      id,
      rowKey,
      rowIndex,
      columnKey: column.key,
      columnLabel,
      oldValue,
      proposedValue: proposed.ok ? proposed.value : rawInput ?? '',
      rawInput,
      status: 'invalid',
      error: messages.rowKeyEditNotSupported(rowKey),
      row,
    };
  }

  if (!proposed.ok) {
    return {
      id,
      rowKey,
      rowIndex,
      columnKey: column.key,
      columnLabel,
      oldValue,
      proposedValue: rawInput ?? '',
      rawInput,
      status: 'invalid',
      error: proposed.error,
      row,
    };
  }

  const validationErr = column.validate?.(proposed.value, {
    value: oldValue,
    row,
    rowKey,
    column,
    rowIndex,
  });
  if (validationErr) {
    return {
      id,
      rowKey,
      rowIndex,
      columnKey: column.key,
      columnLabel,
      oldValue,
      proposedValue: proposed.value,
      rawInput: rawInput ?? (proposed.value === null || proposed.value === undefined ? '' : String(proposed.value)),
      status: 'invalid',
      error: validationErr,
      row,
    };
  }

  if (!allowSameValue && Object.is(oldValue, proposed.value)) {
    return null;
  }

  return {
    id,
    rowKey,
    rowIndex,
    columnKey: column.key,
    columnLabel,
    oldValue,
    proposedValue: proposed.value,
    rawInput,
    status: 'valid',
    error: null,
    row,
  };
}

export function buildPastePreview(params: {
  text: string;
  activeCell: TableCellCoords;
  visibleCols: TableColumn[];
  displayRows: DisplayRow[];
  options: TableOptions;
  messages?: ResolvedTableMessages;
  draftChanges?: ReadonlyMap<string, TableDraftCellChange>;
}): TableBulkChangePreview {
  const { text, activeCell, visibleCols, displayRows, options, messages = defaultTableMessages, draftChanges } = params;
  const matrix = parseTsvClipboard(text);
  if (matrix.length === 0) return recomputeBulkPreviewCounts('paste', []);

  const startColIdx = visibleCols.findIndex((c) => c.key === activeCell.columnKey);
  const startRowIdx = displayRows.findIndex(
    (e) => Boolean(e) && e.kind === 'data' && getTableRowKey(options, e.row, e.dataIndex) === activeCell.rowKey
  );
  if (startColIdx === -1 || startRowIdx === -1) {
    return recomputeBulkPreviewCounts('paste', []);
  }

  const items: TableBulkChangeItem[] = [];
  let dataOffset = 0;

  for (let r = startRowIdx; r < displayRows.length && dataOffset < matrix.length; r++) {
    const entry = displayRows[r];
    if (!entry || entry.kind !== 'data') continue;
    const line = matrix[dataOffset]!;
    dataOffset += 1;
    const rk = getTableRowKey(options, entry.row, entry.dataIndex);

    for (let cOffset = 0; cOffset < line.length; cOffset++) {
      const col = visibleCols[startColIdx + cOffset];
      if (!col) break;
      const raw = line[cOffset]!;
      const curVal = getEffectiveCellValue(rk, col, entry.row, col.key, draftChanges);
      const parsed = parseValueForColumn(raw, col, entry.row, curVal, messages);
      const evaluated = evaluateCandidateItem({
        id: makePreviewItemId(rk, col.key, items.length),
        rowKey: rk,
        rowIndex: entry.dataIndex,
        row: entry.row,
        column: col,
        oldValue: curVal,
        proposed: parsed,
        rawInput: raw,
        options,
        messages,
      });
      if (evaluated) items.push(evaluated);
    }
  }

  return recomputeBulkPreviewCounts('paste', items);
}

export function buildFillPreview(params: {
  ranges: TableCellRange[];
  direction: 'down' | 'right';
  visibleCols: TableColumn[];
  displayRows: DisplayRow[];
  columns: TableColumn[];
  options: TableOptions;
  findDataRowByKey: FindDataRowByKey;
  draftChanges?: ReadonlyMap<string, TableDraftCellChange>;
  messages?: ResolvedTableMessages;
}): TableBulkChangePreview {
  const {
    ranges,
    direction,
    visibleCols,
    displayRows,
    columns,
    options,
    findDataRowByKey,
    draftChanges,
    messages = defaultTableMessages,
  } = params;
  const kind: TableBulkChangeKind = direction === 'down' ? 'fill-down' : 'fill-right';
  if (ranges.length === 0) return recomputeBulkPreviewCounts(kind, []);

  const colByKey = new Map(columns.map((c) => [c.key, c]));
  const itemsByCell = new Map<string, TableBulkChangeItem>();

  for (const range of ranges) {
    const coords = resolveSelectedCellRange([range], null, null, visibleCols, displayRows, options);
    if (coords.length < 2) continue;

    if (direction === 'down') {
      const byCol = new Map<string, TableCellCoords[]>();
      for (const c of coords) {
        const list = byCol.get(c.columnKey) ?? [];
        list.push(c);
        byCol.set(c.columnKey, list);
      }
      for (const [colKey, colCells] of byCol.entries()) {
        if (colCells.length < 2) continue;
        const col = colByKey.get(colKey);
        const sourceEntry = findDataRowByKey(colCells[0]!.rowKey);
        if (!col || !sourceEntry) continue;
        const sourceVal = getEffectiveCellValue(colCells[0]!.rowKey, col, sourceEntry.row, colKey, draftChanges);
        for (let i = 1; i < colCells.length; i++) {
          const target = colCells[i]!;
          const targetEntry = findDataRowByKey(target.rowKey);
          if (!targetEntry) continue;
          const cellKey = makeTableCellKey(target.rowKey, colKey);
          if (itemsByCell.has(cellKey)) continue;
          const curVal = getEffectiveCellValue(target.rowKey, col, targetEntry.row, colKey, draftChanges);
          const coerced = coerceFillValueForColumn(sourceVal, col, targetEntry.row, curVal, messages);
          const item = evaluateCandidateItem({
            id: makePreviewItemId(target.rowKey, colKey, itemsByCell.size),
            rowKey: target.rowKey,
            rowIndex: targetEntry.index,
            row: targetEntry.row,
            column: col,
            oldValue: curVal,
            proposed: coerced,
            rawInput: sourceVal === null || sourceVal === undefined ? '' : String(sourceVal),
            options,
            messages,
          });
          if (item) itemsByCell.set(cellKey, item);
        }
      }
    } else {
      const byRow = new Map<string, TableCellCoords[]>();
      for (const c of coords) {
        const list = byRow.get(c.rowKey) ?? [];
        list.push(c);
        byRow.set(c.rowKey, list);
      }
      for (const [rowKey, rowCells] of byRow.entries()) {
        if (rowCells.length < 2) continue;
        const rowEntry = findDataRowByKey(rowKey);
        if (!rowEntry) continue;
        const sourceColKey = rowCells[0]!.columnKey;
        const sourceVal = getEffectiveCellValue(
          rowKey,
          colByKey.get(sourceColKey),
          rowEntry.row,
          sourceColKey,
          draftChanges
        );
        for (let i = 1; i < rowCells.length; i++) {
          const target = rowCells[i]!;
          const targetCol = colByKey.get(target.columnKey);
          if (!targetCol) continue;
          const cellKey = makeTableCellKey(rowKey, target.columnKey);
          if (itemsByCell.has(cellKey)) continue;
          const curVal = getEffectiveCellValue(rowKey, targetCol, rowEntry.row, target.columnKey, draftChanges);
          const coerced = coerceFillValueForColumn(sourceVal, targetCol, rowEntry.row, curVal, messages);
          const item = evaluateCandidateItem({
            id: makePreviewItemId(rowKey, target.columnKey, itemsByCell.size),
            rowKey,
            rowIndex: rowEntry.index,
            row: rowEntry.row,
            column: targetCol,
            oldValue: curVal,
            proposed: coerced,
            rawInput: sourceVal === null || sourceVal === undefined ? '' : String(sourceVal),
            options,
            messages,
          });
          if (item) itemsByCell.set(cellKey, item);
        }
      }
    }
  }

  return recomputeBulkPreviewCounts(kind, Array.from(itemsByCell.values()));
}

export function buildFillRangePreview(params: {
  sourceRange: TableCellRange;
  targetRange: TableCellRange;
  visibleCols: TableColumn[];
  displayRows: DisplayRow[];
  options: TableOptions;
  findDataRowByKey: FindDataRowByKey;
  draftChanges?: ReadonlyMap<string, TableDraftCellChange>;
  messages?: ResolvedTableMessages;
}): TableBulkChangePreview {
  const {
    sourceRange,
    targetRange,
    visibleCols,
    displayRows,
    options,
    findDataRowByKey,
    draftChanges,
    messages = defaultTableMessages,
  } = params;
  const colIndexByKey = new Map(visibleCols.map((c, idx) => [c.key, idx]));
  const dataDisplayIndices: number[] = [];
  const rowKeyToDataIdx = new Map<string, number>();

  for (let i = 0; i < displayRows.length; i++) {
    const entry = displayRows[i];
    if (entry && entry.kind === 'data') {
      const rk = getTableRowKey(options, entry.row, entry.dataIndex);
      rowKeyToDataIdx.set(rk, dataDisplayIndices.length);
      dataDisplayIndices.push(i);
    }
  }

  const sr1 = rowKeyToDataIdx.get(sourceRange.start.rowKey) ?? -1;
  const sr2 = rowKeyToDataIdx.get(sourceRange.end.rowKey) ?? -1;
  const sc1 = colIndexByKey.get(sourceRange.start.columnKey) ?? -1;
  const sc2 = colIndexByKey.get(sourceRange.end.columnKey) ?? -1;
  const tr1 = rowKeyToDataIdx.get(targetRange.start.rowKey) ?? -1;
  const tr2 = rowKeyToDataIdx.get(targetRange.end.rowKey) ?? -1;
  const tc1 = colIndexByKey.get(targetRange.start.columnKey) ?? -1;
  const tc2 = colIndexByKey.get(targetRange.end.columnKey) ?? -1;
  if ([sr1, sr2, sc1, sc2, tr1, tr2, tc1, tc2].some((v) => v === -1)) {
    return recomputeBulkPreviewCounts('fill-range', []);
  }

  const srMin = Math.min(sr1, sr2);
  const srMax = Math.max(sr1, sr2);
  const scMin = Math.min(sc1, sc2);
  const scMax = Math.max(sc1, sc2);
  const trMin = Math.min(tr1, tr2);
  const trMax = Math.max(tr1, tr2);
  const tcMin = Math.min(tc1, tc2);
  const tcMax = Math.max(tc1, tc2);

  const items: TableBulkChangeItem[] = [];
  const readSeedCell = (dataRowPos: number, colPos: number): unknown => {
    const displayEntry = displayRows[dataDisplayIndices[dataRowPos]!];
    const col = visibleCols[colPos];
    if (!displayEntry || displayEntry.kind !== 'data' || !col) return undefined;
    const rowKey = getTableRowKey(options, displayEntry.row, displayEntry.dataIndex);
    const entry = findDataRowByKey(rowKey);
    return getEffectiveCellValue(rowKey, col, entry?.row ?? displayEntry.row, col.key, draftChanges);
  };

  const inspectTargetCell = (dataRowPos: number, colPos: number, nextValue: unknown): void => {
    const displayEntry = displayRows[dataDisplayIndices[dataRowPos]!];
    const col = visibleCols[colPos];
    if (!displayEntry || displayEntry.kind !== 'data' || !col) return;
    const rowKey = getTableRowKey(options, displayEntry.row, displayEntry.dataIndex);
    const entry = findDataRowByKey(rowKey);
    const row = entry?.row ?? displayEntry.row;
    const rowIndex = entry?.index ?? displayEntry.dataIndex;
    const curVal = getEffectiveCellValue(rowKey, col, row, col.key, draftChanges);
    const item = evaluateCandidateItem({
      id: makePreviewItemId(rowKey, col.key, items.length),
      rowKey,
      rowIndex,
      row,
      column: col,
      oldValue: curVal,
      proposed: { ok: true, value: nextValue },
      rawInput: nextValue === null || nextValue === undefined ? '' : String(nextValue),
      options,
      messages,
    });
    if (item) items.push(item);
  };

  const verticalDelta = Math.max(trMax - srMax, srMin - trMin);
  const horizontalDelta = Math.max(tcMax - scMax, scMin - tcMin);

  if (verticalDelta >= horizontalDelta && verticalDelta > 0) {
    const downCount = trMax - srMax;
    const upCount = srMin - trMin;
    for (let c = scMin; c <= scMax; c++) {
      const seeds: unknown[] = [];
      for (let r = srMin; r <= srMax; r++) seeds.push(readSeedCell(r, c));
      if (downCount > 0) {
        const generated = computeFillSeriesValues(seeds, downCount, 1);
        for (let i = 0; i < generated.length; i++) inspectTargetCell(srMax + 1 + i, c, generated[i]);
      }
      if (upCount > 0) {
        const generated = computeFillSeriesValues(seeds, upCount, -1);
        for (let i = 0; i < generated.length; i++) inspectTargetCell(srMin - 1 - i, c, generated[i]);
      }
    }
    return recomputeBulkPreviewCounts('fill-range', items);
  }

  if (horizontalDelta > 0) {
    const rightCount = tcMax - scMax;
    const leftCount = scMin - tcMin;
    for (let r = srMin; r <= srMax; r++) {
      const seeds: unknown[] = [];
      for (let c = scMin; c <= scMax; c++) seeds.push(readSeedCell(r, c));
      if (rightCount > 0) {
        const generated = computeFillSeriesValues(seeds, rightCount, 1);
        for (let i = 0; i < generated.length; i++) inspectTargetCell(r, scMax + 1 + i, generated[i]);
      }
      if (leftCount > 0) {
        const generated = computeFillSeriesValues(seeds, leftCount, -1);
        for (let i = 0; i < generated.length; i++) inspectTargetCell(r, scMin - 1 - i, generated[i]);
      }
    }
  }

  return recomputeBulkPreviewCounts('fill-range', items);
}

export function updateBulkPreviewItemValue(
  preview: TableBulkChangePreview,
  itemId: string,
  rawValue: string,
  columns: TableColumn[],
  options: TableOptions,
  messages: ResolvedTableMessages = defaultTableMessages
): TableBulkChangePreview {
  const idx = preview.items.findIndex((i) => i.id === itemId);
  if (idx === -1) return preview;
  const current = preview.items[idx]!;
  if (current.status === 'skipped-readonly') return preview;
  const col = columns.find((c) => c.key === current.columnKey);
  if (!col) return preview;

  const parsed = parseValueForColumn(rawValue, col, current.row, current.oldValue, messages);
  const nextItem = evaluateCandidateItem({
    id: current.id,
    rowKey: current.rowKey,
    rowIndex: current.rowIndex,
    row: current.row,
    column: col,
    oldValue: current.oldValue,
    proposed: parsed,
    rawInput: rawValue,
    options,
    messages,
    allowSameValue: true,
  });
  if (!nextItem) return preview;

  const nextItems = preview.items.map((item, i) => (i === idx ? nextItem : item));
  return recomputeBulkPreviewCounts(preview.kind, nextItems);
}

export function extractApplicableBulkChanges(
  preview: TableBulkChangePreview,
  scope: 'valid-rows-only' | 'all-valid-cells' = 'valid-rows-only'
): TableCellChange[] {
  const validRows = scope === 'valid-rows-only' ? new Set(preview.validRowKeys) : null;
  const changes: TableCellChange[] = [];
  for (const item of preview.items) {
    if (item.status !== 'valid') continue;
    if (validRows && !validRows.has(item.rowKey)) continue;
    if (Object.is(item.oldValue, item.proposedValue)) continue;
    changes.push({
      rowKey: item.rowKey,
      columnKey: item.columnKey,
      previousValue: item.oldValue,
      nextValue: item.proposedValue,
      row: item.row,
    });
  }
  return changes;
}
