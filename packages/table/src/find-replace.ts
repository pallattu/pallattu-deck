import { getEffectiveCellValue } from './cell-range.js';
import { isColumnEditable, isRowKeyColumn, parseValueForColumn } from './edit-engine.js';
import { formatTableCellValue, withTableLocale } from './format.js';
import type { ResolvedTableMessages } from './messages.js';
import { getTableRowKey, makeTableCellKey, type DisplayRow } from './row-model.js';
import type {
  TableCellChange,
  TableCellCoords,
  TableColumn,
  TableDraftCellChange,
  TableOptions,
  TableReplaceOptions,
  TableReplacePreview,
  TableReplacePreviewItem,
  TableReplaceScope,
  TableRow,
} from './types.js';

export function replaceTextInCell(
  currentText: string,
  findText: string,
  replaceWith: string,
  matchCase: boolean,
  wholeCell: boolean
): { matched: boolean; nextText: string } {
  if (findText.length === 0) {
    return { matched: false, nextText: currentText };
  }
  if (wholeCell) {
    const matched = matchCase
      ? currentText === findText
      : currentText.toLowerCase() === findText.toLowerCase();
    return {
      matched,
      nextText: matched ? replaceWith : currentText,
    };
  }
  const haystack = matchCase ? currentText : currentText.toLowerCase();
  const needle = matchCase ? findText : findText.toLowerCase();
  let start = haystack.indexOf(needle);
  if (start === -1) {
    return { matched: false, nextText: currentText };
  }
  let out = '';
  let cursor = 0;
  while (start !== -1) {
    out += currentText.slice(cursor, start) + replaceWith;
    cursor = start + findText.length;
    start = haystack.indexOf(needle, cursor);
  }
  out += currentText.slice(cursor);
  return { matched: true, nextText: out };
}

function formatReplaceCellText(
  value: unknown,
  col: TableColumn,
  row: TableRow,
  locale?: string
): string {
  if (col.format) return col.format(value, row);
  if (col.valueFormat) return formatTableCellValue(value, withTableLocale(col.valueFormat, locale));
  if (value === null || value === undefined) return '';
  return String(value);
}

export interface PreviewTableReplaceParams {
  replaceOptions: TableReplaceOptions;
  processedRows: TableRow[];
  displayRows: DisplayRow[];
  visibleCols: TableColumn[];
  tableOptions: TableOptions;
  messages: ResolvedTableMessages;
  draftChanges?: ReadonlyMap<string, TableDraftCellChange>;
  activeCell?: TableCellCoords | null;
  selectedCells?: TableCellCoords[];
  resolveRowKey?: (row: TableRow, index: number) => string;
  hasRemoteModel?: boolean;
  isPivotActive?: boolean;
}

/**
 * Computes a pure preview of scoped Find & Replace matches over local filtered rows,
 * a single column, or the active cell selection without mutating grid state.
 */
export function previewTableReplace(params: PreviewTableReplaceParams): TableReplacePreview {
  const {
    replaceOptions,
    processedRows,
    displayRows,
    visibleCols,
    tableOptions,
    messages,
    draftChanges,
    activeCell,
    selectedCells,
    hasRemoteModel = false,
    isPivotActive = false,
  } = params;

  const query = replaceOptions.find;
  const replaceWith = replaceOptions.replaceWith;
  const scope: TableReplaceScope = replaceOptions.scope ?? 'filtered';
  const matchCase = Boolean(replaceOptions.matchCase);
  const wholeCell = Boolean(replaceOptions.wholeCell);
  const targetColumnKey =
    scope === 'column'
      ? replaceOptions.columnKey ?? activeCell?.columnKey ?? visibleCols[0]?.key
      : replaceOptions.columnKey;

  const items: TableReplacePreviewItem[] = [];
  const changes: TableCellChange[] = [];
  let applicableCount = 0;
  let skippedProtectedCount = 0;
  let skippedInvalidCount = 0;

  if (!query || visibleCols.length === 0) {
    return {
      query,
      replaceWith,
      scope,
      columnKey: targetColumnKey,
      matchCase,
      wholeCell,
      totalMatches: 0,
      applicableCount: 0,
      skippedProtectedCount: 0,
      skippedInvalidCount: 0,
      items,
      changes,
    };
  }

  const resolveKey =
    params.resolveRowKey ?? ((row: TableRow, index: number) => getTableRowKey(tableOptions, row, index));

  const displayIndexByRowKey = new Map<string, number>();
  for (let i = 0; i < displayRows.length; i++) {
    const entry = displayRows[i]!;
    if (entry.kind === 'data') {
      displayIndexByRowKey.set(resolveKey(entry.row, entry.dataIndex), i);
    }
  }

  const selectedCellKeys =
    scope === 'selection'
      ? new Set((selectedCells ?? []).map((cell) => makeTableCellKey(cell.rowKey, cell.columnKey)))
      : null;

  const scopedCols =
    scope === 'column'
      ? visibleCols.filter((col) => col.key === targetColumnKey)
      : visibleCols;

  const sourceRowIndexMap = new Map<TableRow, number>();
  for (let i = 0; i < tableOptions.rows.length; i++) {
    sourceRowIndexMap.set(tableOptions.rows[i]!, i);
  }

  for (let i = 0; i < processedRows.length; i++) {
    const row = processedRows[i]!;
    const sourceIdx = sourceRowIndexMap.get(row) ?? i;
    const rowKey = resolveKey(row, sourceIdx);
    const displayIndex = displayIndexByRowKey.get(rowKey) ?? i;

    for (const col of scopedCols) {
      if (selectedCellKeys && !selectedCellKeys.has(makeTableCellKey(rowKey, col.key))) {
        continue;
      }
      const currentValue = getEffectiveCellValue(rowKey, col, row, col.key, draftChanges);
      const currentText = formatReplaceCellText(currentValue, col, row, tableOptions.locale);
      const replaced = replaceTextInCell(currentText, query, replaceWith, matchCase, wholeCell);
      if (!replaced.matched) continue;

      const columnLabel = col.label ?? col.key;
      const isProtected =
        hasRemoteModel ||
        isPivotActive ||
        isRowKeyColumn(tableOptions, col.key) ||
        !isColumnEditable(tableOptions, col, row);

      if (isProtected) {
        skippedProtectedCount += 1;
        items.push({
          rowKey,
          columnKey: col.key,
          columnLabel,
          displayIndex,
          currentValue,
          currentText,
          nextRawText: replaced.nextText,
          nextValue: currentValue,
          applicable: false,
          skipReason: 'protected',
          error: messages.replaceProtectedLabel,
        });
        continue;
      }

      const parsed = parseValueForColumn(replaced.nextText, col, row, currentValue, messages);
      if (!parsed.ok) {
        skippedInvalidCount += 1;
        items.push({
          rowKey,
          columnKey: col.key,
          columnLabel,
          displayIndex,
          currentValue,
          currentText,
          nextRawText: replaced.nextText,
          nextValue: replaced.nextText,
          applicable: false,
          skipReason: 'invalid',
          error: parsed.error,
        });
        continue;
      }

      const customError = col.validate?.(parsed.value, {
        value: parsed.value,
        row,
        rowKey,
        column: col,
        rowIndex: sourceIdx,
      });
      if (typeof customError === 'string' && customError.length > 0) {
        skippedInvalidCount += 1;
        items.push({
          rowKey,
          columnKey: col.key,
          columnLabel,
          displayIndex,
          currentValue,
          currentText,
          nextRawText: replaced.nextText,
          nextValue: parsed.value,
          applicable: false,
          skipReason: 'invalid',
          error: customError,
        });
        continue;
      }

      applicableCount += 1;
      items.push({
        rowKey,
        columnKey: col.key,
        columnLabel,
        displayIndex,
        currentValue,
        currentText,
        nextRawText: replaced.nextText,
        nextValue: parsed.value,
        applicable: true,
      });
      changes.push({
        rowKey,
        columnKey: col.key,
        previousValue: currentValue,
        nextValue: parsed.value,
        row,
      });
    }
  }

  return {
    query,
    replaceWith,
    scope,
    columnKey: targetColumnKey,
    matchCase,
    wholeCell,
    totalMatches: items.length,
    applicableCount,
    skippedProtectedCount,
    skippedInvalidCount,
    items,
    changes,
  };
}

/**
 * Selects the next applicable replace change starting at or after the currently active cell,
 * wrapping back to the beginning when the cursor is past the final applicable match.
 */
export function pickNextApplicableReplaceItem(
  preview: TableReplacePreview,
  activeCell: TableCellCoords | null
): { item: TableReplacePreviewItem; change: TableCellChange } | null {
  const applicableItems = preview.items.filter((item) => item.applicable);
  if (applicableItems.length === 0 || preview.changes.length === 0) return null;

  let chosenIdx = 0;
  if (activeCell) {
    const exactOrAfter = applicableItems.findIndex((item) => {
      if (item.rowKey === activeCell.rowKey && item.columnKey === activeCell.columnKey) return true;
      return false;
    });
    if (exactOrAfter >= 0) {
      chosenIdx = exactOrAfter;
    } else {
      const anyItemIdx = preview.items.findIndex(
        (item) => item.rowKey === activeCell.rowKey && item.columnKey === activeCell.columnKey
      );
      if (anyItemIdx >= 0) {
        const nextApplicableAfter = preview.items.findIndex(
          (item, idx) => idx >= anyItemIdx && item.applicable
        );
        if (nextApplicableAfter >= 0) {
          const targetItem = preview.items[nextApplicableAfter]!;
          chosenIdx = Math.max(0, applicableItems.indexOf(targetItem));
        }
      }
    }
  }

  const item = applicableItems[chosenIdx] ?? applicableItems[0]!;
  const change = preview.changes[chosenIdx] ?? preview.changes[0]!;
  return { item, change };
}
