import {
  computeSelectionSummary,
  isColumnEditable,
  parseTsvClipboard,
  parseValueForColumn,
  parseValueForEditor,
  resolveEditorType,
  serializeGridToTsv,
} from './edit-engine.js';
import { defaultTableMessages, type ResolvedTableMessages } from './messages.js';
import { forEachMaterializedDisplayRow, isSparseRemoteDisplayRows } from './remote-view.js';
import { getTableCellValue, getTableRowKey, makeTableCellKey, type DisplayRow } from './row-model.js';
import type {
  TableCellChange,
  TableCellCoords,
  TableCellRange,
  TableColumn,
  TableDraftCellChange,
  TableOptions,
  TableRangeData,
  TableRow,
  TableSelectionSummary,
} from './types.js';

export function getEffectiveCellValue(
  rowKey: string,
  col: TableColumn | undefined,
  row: TableRow,
  colKey: string,
  draftChanges?: ReadonlyMap<string, TableDraftCellChange>
): unknown {
  const draft = draftChanges?.get(makeTableCellKey(rowKey, colKey));
  if (draft) return draft.draftValue;
  return col ? getTableCellValue(row, col) : row[colKey];
}

export type FindDataRowByKey = (rowKey: string) => { row: TableRow; index: number } | null;

function memoizeFindDataRowByKey(lookup: FindDataRowByKey): FindDataRowByKey {
  const cache = new Map<string, { row: TableRow; index: number } | null>();
  return (rowKey: string) => {
    if (cache.has(rowKey)) return cache.get(rowKey)!;
    const hit = lookup(rowKey);
    cache.set(rowKey, hit);
    return hit;
  };
}

interface DisplayRowIndexCache {
  rowKeyOpt: TableOptions['rowKey'];
  length: number;
  rowIndexByKey: Map<string, number>;
}

const displayRowIndexCache = new WeakMap<DisplayRow[], DisplayRowIndexCache>();

function getDisplayRowIndexMap(
  displayRows: DisplayRow[],
  options: TableOptions,
  resolveRowKey?: (row: TableRow, dataIndex: number) => string
): Map<string, number> {
  const isSparse = isSparseRemoteDisplayRows(displayRows);
  if (!isSparse) {
    const cached = displayRowIndexCache.get(displayRows);
    if (cached && cached.rowKeyOpt === options.rowKey && cached.length === displayRows.length) {
      return cached.rowIndexByKey;
    }
  }
  const getKey = resolveRowKey ?? ((row: TableRow, dataIndex: number) => getTableRowKey(options, row, dataIndex));
  const rowIndexByKey = new Map<string, number>();
  forEachMaterializedDisplayRow(displayRows, (entry, i) => {
    if (entry.kind === 'data') {
      rowIndexByKey.set(getKey(entry.row, entry.dataIndex), i);
    }
  });
  if (!isSparse) {
    displayRowIndexCache.set(displayRows, {
      rowKeyOpt: options.rowKey,
      length: displayRows.length,
      rowIndexByKey,
    });
  }
  return rowIndexByKey;
}

export function resolveFillHandleCorner(
  ranges: TableCellRange[],
  activeCell: TableCellCoords | null,
  visibleCols: TableColumn[],
  displayRows: DisplayRow[],
  options: TableOptions,
  resolveRowKey?: (row: TableRow, dataIndex: number) => string
): { cornerCell: TableCellCoords; sourceRange: TableCellRange } | null {
  const lastRange = ranges.length > 0 ? ranges[ranges.length - 1]! : activeCell ? { start: activeCell, end: activeCell } : null;
  if (!lastRange) return null;

  const colIndexByKey = new Map(visibleCols.map((c, idx) => [c.key, idx]));
  const c1 = colIndexByKey.get(lastRange.start.columnKey) ?? -1;
  const c2 = colIndexByKey.get(lastRange.end.columnKey) ?? -1;
  if (c1 === -1 || c2 === -1) {
    return null;
  }
  const maxC = Math.max(c1, c2);

  const getKey = resolveRowKey ?? ((row: TableRow, dataIndex: number) => getTableRowKey(options, row, dataIndex));
  const rowIndexByKey = getDisplayRowIndexMap(displayRows, options, resolveRowKey);
  const r1 = rowIndexByKey.get(lastRange.start.rowKey) ?? -1;
  const r2 = rowIndexByKey.get(lastRange.end.rowKey) ?? -1;
  if (r1 === -1 || r2 === -1) {
    return null;
  }
  const maxR = Math.max(r1, r2);
  const entry = displayRows[maxR];
  if (!entry || entry.kind !== 'data') return null;
  const cornerCell: TableCellCoords = {
    rowKey: getKey(entry.row, entry.dataIndex),
    columnKey: visibleCols[maxC]!.key,
  };
  return { cornerCell, sourceRange: lastRange };
}

export function resolveSelectedCellRange(
  ranges: TableCellRange[],
  activeCell: TableCellCoords | null,
  rangeAnchor: TableCellCoords | null,
  visibleCols: TableColumn[],
  displayRows: DisplayRow[],
  options: TableOptions,
  resolveRowKey?: (row: TableRow, dataIndex: number) => string
): TableCellCoords[] {
  const effectiveRanges: TableCellRange[] =
    ranges.length > 0
      ? ranges
      : activeCell
        ? [{ start: rangeAnchor ?? activeCell, end: activeCell }]
        : [];
  if (effectiveRanges.length === 0) return [];

  const getKey = resolveRowKey ?? ((row: TableRow, dataIndex: number) => getTableRowKey(options, row, dataIndex));
  const colIndexByKey = new Map(visibleCols.map((c, idx) => [c.key, idx]));

  if (
    effectiveRanges.length === 1 &&
    effectiveRanges[0]!.start.rowKey === effectiveRanges[0]!.end.rowKey &&
    effectiveRanges[0]!.start.columnKey === effectiveRanges[0]!.end.columnKey
  ) {
    const single = effectiveRanges[0]!.start;
    if (!colIndexByKey.has(single.columnKey)) return [];
  }

  const rowIndexByKey = getDisplayRowIndexMap(displayRows, options, resolveRowKey);

  if (effectiveRanges.length === 1) {
    const range = effectiveRanges[0]!;
    const colStart = colIndexByKey.get(range.start.columnKey) ?? -1;
    const colEnd = colIndexByKey.get(range.end.columnKey) ?? -1;
    const rowStart = rowIndexByKey.get(range.start.rowKey) ?? -1;
    const rowEnd = rowIndexByKey.get(range.end.rowKey) ?? -1;
    if (colStart === -1 || colEnd === -1 || rowStart === -1 || rowEnd === -1) {
      return [];
    }
    const rMin = Math.min(rowStart, rowEnd);
    const rMax = Math.max(rowStart, rowEnd);
    const cMin = Math.min(colStart, colEnd);
    const cMax = Math.max(colStart, colEnd);
    const coords: TableCellCoords[] = [];
    for (let r = rMin; r <= rMax; r++) {
      const entry = displayRows[r];
      if (!entry || entry.kind !== 'data') continue;
      const rk = getKey(entry.row, entry.dataIndex);
      for (let c = cMin; c <= cMax; c++) {
        coords.push({ rowKey: rk, columnKey: visibleCols[c]!.key });
      }
    }
    return coords;
  }

  // Union cells across all ranges (overlaps counted once), sorted in display-row then visible-column order
  const selectedByRowCol = new Map<
    string,
    { rowIdx: number; colIdx: number; coords: TableCellCoords }
  >();
  for (const range of effectiveRanges) {
    const colStart = colIndexByKey.get(range.start.columnKey) ?? -1;
    const colEnd = colIndexByKey.get(range.end.columnKey) ?? -1;
    const rowStart = rowIndexByKey.get(range.start.rowKey) ?? -1;
    const rowEnd = rowIndexByKey.get(range.end.rowKey) ?? -1;
    if (colStart === -1 || colEnd === -1 || rowStart === -1 || rowEnd === -1) {
      continue;
    }
    const rMin = Math.min(rowStart, rowEnd);
    const rMax = Math.max(rowStart, rowEnd);
    const cMin = Math.min(colStart, colEnd);
    const cMax = Math.max(colStart, colEnd);
    for (let r = rMin; r <= rMax; r++) {
      const entry = displayRows[r];
      if (!entry || entry.kind !== 'data') continue;
      const rk = getKey(entry.row, entry.dataIndex);
      for (let c = cMin; c <= cMax; c++) {
        const ck = visibleCols[c]!.key;
        const key = makeTableCellKey(rk, ck);
        if (!selectedByRowCol.has(key)) {
          selectedByRowCol.set(key, {
            rowIdx: r,
            colIdx: c,
            coords: { rowKey: rk, columnKey: ck },
          });
        }
      }
    }
  }

  return Array.from(selectedByRowCol.values())
    .sort((a, b) => (a.rowIdx !== b.rowIdx ? a.rowIdx - b.rowIdx : a.colIdx - b.colIdx))
    .map((item) => item.coords);
}

export function computeTableSelectionSummary(
  coords: TableCellCoords[],
  columns: TableColumn[],
  findDataRowByKey: FindDataRowByKey
): TableSelectionSummary {
  const colByKey = new Map(columns.map((c) => [c.key, c]));
  const lookupRow = memoizeFindDataRowByKey(findDataRowByKey);
  const values: unknown[] = [];
  for (const c of coords) {
    const entry = lookupRow(c.rowKey);
    if (entry) {
      const col = colByKey.get(c.columnKey);
      values.push(col ? getTableCellValue(entry.row, col) : entry.row[c.columnKey]);
    }
  }
  return computeSelectionSummary(values);
}

export function extractSelectedRangeData(params: {
  coords: TableCellCoords[];
  override?: { rowKeys?: string[]; columnKeys?: string[] };
  visibleCols: TableColumn[];
  processedRows: TableRow[];
  options: TableOptions;
  resolveRowKey?: (row: TableRow, fallbackIndex: number) => string;
}): TableRangeData {
  const { coords, override, visibleCols, processedRows, options, resolveRowKey } = params;
  const rowKeySet = new Set(override?.rowKeys ?? coords.map((c) => c.rowKey));
  const colKeySet = new Set(override?.columnKeys ?? coords.map((c) => c.columnKey));
  if (rowKeySet.size === 0 || colKeySet.size === 0) {
    return { rowKeys: [], columnKeys: [], rows: [], categoryField: null, numericFields: [] };
  }
  const selectedCols = visibleCols.filter((c) => colKeySet.has(c.key));
  const colKeys = selectedCols.map((c) => c.key);

  const sourceIndexMap = resolveRowKey ? null : new Map<TableRow, number>();
  if (sourceIndexMap) {
    for (let i = 0; i < options.rows.length; i++) {
      sourceIndexMap.set(options.rows[i]!, i);
    }
  }
  const matchedRows: Array<{ rowKey: string; row: TableRow }> = [];
  for (let i = 0; i < processedRows.length; i++) {
    const row = processedRows[i]!;
    const rk = resolveRowKey
      ? resolveRowKey(row, i)
      : getTableRowKey(options, row, sourceIndexMap!.get(row) ?? i);
    if (rowKeySet.has(rk)) {
      matchedRows.push({ rowKey: rk, row });
    }
  }

  const numericFields: string[] = [];
  let categoryField: string | null = null;
  for (const col of selectedCols) {
    let hasNumber = false;
    let hasNonNumber = false;
    for (const item of matchedRows) {
      const val =
        typeof col.valueGetter === 'function' ? col.valueGetter(item.row, col) : item.row[col.key];
      if (val === null || val === undefined || val === '') continue;
      if (typeof val === 'number' && Number.isFinite(val)) hasNumber = true;
      else hasNonNumber = true;
    }
    if (hasNumber && !hasNonNumber) {
      numericFields.push(col.key);
    } else if (!categoryField) {
      categoryField = col.key;
    }
  }

  let fallbackCategoryCol: TableColumn | null = null;
  if (!categoryField && matchedRows.length > 0) {
    fallbackCategoryCol =
      visibleCols.find((c) => !colKeySet.has(c.key) && typeof getTableCellValue(matchedRows[0]!.row, c) === 'string') ??
      null;
    categoryField = fallbackCategoryCol ? fallbackCategoryCol.key : '__rowKey';
  }

  const extractedRows: TableRow[] = matchedRows.map(({ rowKey, row }) => {
    const out: TableRow = {};
    if (categoryField === '__rowKey') {
      out.__rowKey = rowKey;
    } else if (fallbackCategoryCol) {
      out[fallbackCategoryCol.key] = row[fallbackCategoryCol.key];
    }
    for (const col of selectedCols) {
      out[col.key] =
        typeof col.valueGetter === 'function' ? col.valueGetter(row, col) : row[col.key];
    }
    return out;
  });

  return {
    rowKeys: matchedRows.map((m) => m.rowKey),
    columnKeys: colKeys,
    rows: extractedRows,
    categoryField,
    numericFields,
  };
}

export function buildSelectionTsv(
  coords: TableCellCoords[],
  columns: TableColumn[],
  findDataRowByKey: FindDataRowByKey,
  includeHeaders = false
): string {
  if (coords.length === 0) return '';
  const colByKey = new Map(columns.map((c) => [c.key, c]));
  const lookupRow = memoizeFindDataRowByKey(findDataRowByKey);
  const byRow = new Map<string, Map<string, unknown>>();
  const rowOrder: string[] = [];
  const colOrder: string[] = [];
  const colOrderSet = new Set<string>();
  for (const c of coords) {
    let rowMap = byRow.get(c.rowKey);
    if (!rowMap) {
      rowMap = new Map();
      byRow.set(c.rowKey, rowMap);
      rowOrder.push(c.rowKey);
    }
    if (!colOrderSet.has(c.columnKey)) {
      colOrderSet.add(c.columnKey);
      colOrder.push(c.columnKey);
    }
    const entry = lookupRow(c.rowKey);
    const col = colByKey.get(c.columnKey);
    const val = entry
      ? col
        ? getTableCellValue(entry.row, col)
        : entry.row[c.columnKey]
      : undefined;
    rowMap.set(c.columnKey, val);
  }
  const grid: unknown[][] = rowOrder.map((rk) => colOrder.map((ck) => byRow.get(rk)!.get(ck)));
  if (includeHeaders) {
    const headerRow = colOrder.map((ck) => {
      const col = colByKey.get(ck);
      return col?.label ?? ck;
    });
    grid.unshift(headerRow);
  }
  return serializeGridToTsv(grid);
}

export function buildPasteChanges(params: {
  text: string;
  activeCell: TableCellCoords;
  visibleCols: TableColumn[];
  displayRows: DisplayRow[];
  options: TableOptions;
  messages: ResolvedTableMessages;
  draftChanges?: ReadonlyMap<string, TableDraftCellChange>;
}): { changes: TableCellChange[]; rejected: string[]; earlyResult?: { applied: number; rejected: string[] } } {
  const { text, activeCell, visibleCols, displayRows, options, messages, draftChanges } = params;
  const matrix = parseTsvClipboard(text);
  if (matrix.length === 0) {
    return { changes: [], rejected: [], earlyResult: { applied: 0, rejected: [] } };
  }

  const startColIdx = visibleCols.findIndex((c) => c.key === activeCell.columnKey);
  const startRowIdx = displayRows.findIndex(
    (e) =>
      e.kind === 'data' &&
      getTableRowKey(options, e.row, e.dataIndex) === activeCell.rowKey
  );
  if (startColIdx === -1 || startRowIdx === -1) {
    return {
      changes: [],
      rejected: ['Active cell is not visible.'],
      earlyResult: { applied: 0, rejected: ['Active cell is not visible.'] },
    };
  }

  const changes: TableCellChange[] = [];
  const rejected: string[] = [];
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
      if (!isColumnEditable(options, col, entry.row)) {
        rejected.push(`Column "${col.key}" is read-only.`);
        continue;
      }
      const raw = line[cOffset]!;
      const curVal = getEffectiveCellValue(rk, col, entry.row, col.key, draftChanges);
      const parsed = parseValueForColumn(raw, col, entry.row, curVal, messages);
      if (!parsed.ok) {
        rejected.push(`Row ${rk} (${col.key}): ${parsed.error}`);
        continue;
      }
      if (options.editMode !== 'batch') {
        const validationErr = col.validate?.(parsed.value, {
          value: curVal,
          row: entry.row,
          rowKey: rk,
          column: col,
          rowIndex: entry.dataIndex,
        });
        if (validationErr) {
          rejected.push(`Row ${rk} (${col.key}): ${validationErr}`);
          continue;
        }
      }
      if (curVal !== parsed.value) {
        changes.push({
          rowKey: rk,
          columnKey: col.key,
          previousValue: curVal,
          nextValue: parsed.value,
          row: entry.row,
        });
      }
    }
  }

  return { changes, rejected };
}

export function coerceFillValueForColumn(
  sourceVal: unknown,
  targetCol: TableColumn,
  targetRow: TableRow,
  targetCurVal: unknown,
  messages: ResolvedTableMessages
): { ok: true; value: unknown } | { ok: false; error: string } {
  const editorType = resolveEditorType(targetCol, targetCurVal);
  if (typeof targetCol.valueParser === 'function') {
    const raw = sourceVal === null || sourceVal === undefined ? '' : String(sourceVal);
    try {
      const parsed = parseValueForColumn(raw, targetCol, targetRow, targetCurVal, messages);
      if (!parsed.ok) return parsed;
      if (typeof parsed.value === 'number' && !Number.isFinite(parsed.value)) {
        return { ok: false, error: messages.invalidNumber(raw) };
      }
      if (editorType === 'number' && parsed.value !== null && typeof parsed.value !== 'number') {
        return { ok: false, error: messages.invalidNumber(raw) };
      }
      return parsed;
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }
  if (editorType === 'number') {
    if (sourceVal === null || sourceVal === undefined || sourceVal === '') {
      return { ok: true, value: null };
    }
    if (typeof sourceVal === 'number') {
      return Number.isFinite(sourceVal)
        ? { ok: true, value: sourceVal }
        : { ok: false, error: messages.invalidNumber(String(sourceVal)) };
    }
    return parseValueForEditor(String(sourceVal), 'number', targetCol.editorOptions, messages);
  }
  if (editorType === 'boolean') {
    if (typeof sourceVal === 'boolean') return { ok: true, value: sourceVal };
    const raw = sourceVal === null || sourceVal === undefined ? '' : String(sourceVal);
    return parseValueForEditor(raw, 'boolean', targetCol.editorOptions, messages);
  }
  if (
    editorType === 'date' ||
    editorType === 'select' ||
    editorType === 'autocomplete' ||
    editorType === 'multiselect'
  ) {
    const raw = Array.isArray(sourceVal)
      ? sourceVal.join(', ')
      : sourceVal === null || sourceVal === undefined
        ? ''
        : String(sourceVal);
    return parseValueForEditor(raw, editorType, targetCol.editorOptions, messages);
  }
  return { ok: true, value: sourceVal };
}

export function buildFillDownResult(
  coords: TableCellCoords[],
  columns: TableColumn[],
  options: TableOptions,
  findDataRowByKey: FindDataRowByKey,
  draftChanges?: ReadonlyMap<string, TableDraftCellChange>,
  messages: ResolvedTableMessages = defaultTableMessages
): { changes: TableCellChange[]; rejected: string[] } {
  if (coords.length < 2) return { changes: [], rejected: [] };
  const lookupRow = memoizeFindDataRowByKey(findDataRowByKey);
  const byCol = new Map<string, TableCellCoords[]>();
  for (const c of coords) {
    const list = byCol.get(c.columnKey) ?? [];
    list.push(c);
    byCol.set(c.columnKey, list);
  }

  const changes: TableCellChange[] = [];
  const rejected: string[] = [];
  for (const [colKey, colCells] of byCol.entries()) {
    if (colCells.length < 2) continue;
    const col = columns.find((c) => c.key === colKey);
    const sourceRowKey = colCells[0]!.rowKey;
    const sourceEntry = lookupRow(sourceRowKey);
    if (!col || !sourceEntry) continue;
    const sourceVal = getEffectiveCellValue(sourceRowKey, col, sourceEntry.row, colKey, draftChanges);

    for (let i = 1; i < colCells.length; i++) {
      const target = colCells[i]!;
      const targetEntry = lookupRow(target.rowKey);
      if (!targetEntry || !isColumnEditable(options, col, targetEntry.row)) continue;
      const targetCurVal = getEffectiveCellValue(target.rowKey, col, targetEntry.row, colKey, draftChanges);
      const coerced = coerceFillValueForColumn(sourceVal, col, targetEntry.row, targetCurVal, messages);
      if (!coerced.ok) {
        rejected.push(`Row ${target.rowKey} (${colKey}): ${coerced.error}`);
        continue;
      }
      if (options.editMode !== 'batch') {
        const validationErr = col.validate?.(coerced.value, {
          value: targetCurVal,
          row: targetEntry.row,
          rowKey: target.rowKey,
          column: col,
          rowIndex: targetEntry.index,
        });
        if (validationErr) {
          rejected.push(`Row ${target.rowKey} (${colKey}): ${validationErr}`);
          continue;
        }
      }
      if (targetCurVal !== coerced.value) {
        changes.push({
          rowKey: target.rowKey,
          columnKey: colKey,
          previousValue: targetCurVal,
          nextValue: coerced.value,
          row: targetEntry.row,
        });
      }
    }
  }

  return { changes, rejected };
}

export function buildFillDownChanges(
  coords: TableCellCoords[],
  columns: TableColumn[],
  options: TableOptions,
  findDataRowByKey: FindDataRowByKey,
  draftChanges?: ReadonlyMap<string, TableDraftCellChange>
): TableCellChange[] {
  return buildFillDownResult(coords, columns, options, findDataRowByKey, draftChanges).changes;
}

export function buildFillRightResult(
  coords: TableCellCoords[],
  columns: TableColumn[],
  options: TableOptions,
  findDataRowByKey: FindDataRowByKey,
  draftChanges?: ReadonlyMap<string, TableDraftCellChange>,
  messages: ResolvedTableMessages = defaultTableMessages
): { changes: TableCellChange[]; rejected: string[] } {
  if (coords.length < 2) return { changes: [], rejected: [] };
  const lookupRow = memoizeFindDataRowByKey(findDataRowByKey);
  const byRow = new Map<string, TableCellCoords[]>();
  for (const c of coords) {
    const list = byRow.get(c.rowKey) ?? [];
    list.push(c);
    byRow.set(c.rowKey, list);
  }

  const colByKey = new Map(columns.map((c) => [c.key, c]));
  const changes: TableCellChange[] = [];
  const rejected: string[] = [];
  for (const [rowKey, rowCells] of byRow.entries()) {
    if (rowCells.length < 2) continue;
    const rowEntry = lookupRow(rowKey);
    if (!rowEntry) continue;
    const sourceColKey = rowCells[0]!.columnKey;
    const sourceCol = colByKey.get(sourceColKey);
    const sourceVal = getEffectiveCellValue(rowKey, sourceCol, rowEntry.row, sourceColKey, draftChanges);

    for (let i = 1; i < rowCells.length; i++) {
      const target = rowCells[i]!;
      const targetCol = colByKey.get(target.columnKey);
      if (!targetCol || !isColumnEditable(options, targetCol, rowEntry.row)) continue;
      const targetCurVal = getEffectiveCellValue(
        rowKey,
        targetCol,
        rowEntry.row,
        target.columnKey,
        draftChanges
      );
      const coerced = coerceFillValueForColumn(sourceVal, targetCol, rowEntry.row, targetCurVal, messages);
      if (!coerced.ok) {
        rejected.push(`Row ${rowKey} (${target.columnKey}): ${coerced.error}`);
        continue;
      }
      if (options.editMode !== 'batch') {
        const validationErr = targetCol.validate?.(coerced.value, {
          value: targetCurVal,
          row: rowEntry.row,
          rowKey,
          column: targetCol,
          rowIndex: rowEntry.index,
        });
        if (validationErr) {
          rejected.push(`Row ${rowKey} (${target.columnKey}): ${validationErr}`);
          continue;
        }
      }
      if (targetCurVal !== coerced.value) {
        changes.push({
          rowKey,
          columnKey: target.columnKey,
          previousValue: targetCurVal,
          nextValue: coerced.value,
          row: rowEntry.row,
        });
      }
    }
  }

  return { changes, rejected };
}

export function buildFillRightChanges(
  coords: TableCellCoords[],
  columns: TableColumn[],
  options: TableOptions,
  findDataRowByKey: FindDataRowByKey,
  draftChanges?: ReadonlyMap<string, TableDraftCellChange>
): TableCellChange[] {
  return buildFillRightResult(coords, columns, options, findDataRowByKey, draftChanges).changes;
}

export function buildMultiRangeFillResult(params: {
  ranges: TableCellRange[];
  direction: 'down' | 'right';
  visibleCols: TableColumn[];
  displayRows: DisplayRow[];
  columns: TableColumn[];
  options: TableOptions;
  findDataRowByKey: FindDataRowByKey;
  draftChanges?: ReadonlyMap<string, TableDraftCellChange>;
  messages?: ResolvedTableMessages;
}): { changes: TableCellChange[]; rejected: string[] } {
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
  if (ranges.length === 0) return { changes: [], rejected: [] };

  const colByKey = new Map(columns.map((c) => [c.key, c]));
  const mergedByCell = new Map<string, TableCellChange>();
  const seedByCell = new Map<string, unknown>();
  const rejected: string[] = [];

  for (const range of ranges) {
    const coords = resolveSelectedCellRange([range], null, null, visibleCols, displayRows, options);
    if (coords.length < 2) continue;

    if (direction === 'down') {
      const seenCol = new Set<string>();
      for (const c of coords) {
        if (seenCol.has(c.columnKey)) continue;
        seenCol.add(c.columnKey);
        const entry = findDataRowByKey(c.rowKey);
        if (entry) {
          seedByCell.set(
            makeTableCellKey(c.rowKey, c.columnKey),
            getEffectiveCellValue(c.rowKey, colByKey.get(c.columnKey), entry.row, c.columnKey, draftChanges)
          );
        }
      }
    } else {
      const seenRow = new Set<string>();
      for (const c of coords) {
        if (seenRow.has(c.rowKey)) continue;
        seenRow.add(c.rowKey);
        const entry = findDataRowByKey(c.rowKey);
        if (entry) {
          seedByCell.set(
            makeTableCellKey(c.rowKey, c.columnKey),
            getEffectiveCellValue(c.rowKey, colByKey.get(c.columnKey), entry.row, c.columnKey, draftChanges)
          );
        }
      }
    }

    const res =
      direction === 'down'
        ? buildFillDownResult(coords, columns, options, findDataRowByKey, draftChanges, messages)
        : buildFillRightResult(coords, columns, options, findDataRowByKey, draftChanges, messages);

    rejected.push(...res.rejected);
    for (const ch of res.changes) {
      const cellKey = makeTableCellKey(ch.rowKey, ch.columnKey);
      const existing = mergedByCell.get(cellKey);
      if (existing && !Object.is(existing.nextValue, ch.nextValue)) {
        return {
          changes: [],
          rejected: ['Overlapping fill ranges have conflicting source values.'],
        };
      }
      if (!existing) {
        mergedByCell.set(cellKey, ch);
      }
    }
  }

  for (const [cellKey, ch] of mergedByCell.entries()) {
    if (seedByCell.has(cellKey) && !Object.is(seedByCell.get(cellKey), ch.nextValue)) {
      return {
        changes: [],
        rejected: ['Overlapping fill ranges have conflicting source values.'],
      };
    }
  }

  return { changes: Array.from(mergedByCell.values()), rejected };
}
