import { defaultTableMessages, type TableMessages } from './messages.js';
import { getTableRowKey } from './row-model.js';
import type {
  TableCellChange,
  TableColumn,
  TableEditorType,
  TableOptions,
  TableRow,
  TableSelectionSummary,
} from './types.js';

export function isRowKeyColumn(options: TableOptions, columnKey: string): boolean {
  return typeof options.rowKey !== 'function' && columnKey === (options.rowKey ?? 'id');
}

export function isColumnEditable(
  options: TableOptions,
  column: TableColumn,
  row: TableRow
): boolean {
  if (isRowKeyColumn(options, column.key)) return false;
  if (typeof column.editable === 'function') return column.editable(row);
  if (typeof column.editable === 'boolean') return column.editable;
  return Boolean(options.editable);
}

export function resolveEditorType(column: TableColumn, currentValue: unknown): TableEditorType {
  if (typeof column.editor === 'string') return column.editor;
  if (column.editorOptions && column.editorOptions.length > 0) return 'select';
  if (typeof currentValue === 'boolean') return 'boolean';
  if (typeof currentValue === 'number') return 'number';
  if (column.filterType === 'date') return 'date';
  return 'text';
}

export function parseValueForColumn(
  raw: string,
  column: TableColumn,
  row: TableRow,
  currentValue: unknown,
  messages: TableMessages = defaultTableMessages
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (typeof column.valueParser === 'function') {
    return { ok: true, value: column.valueParser(raw, row, column) };
  }
  const editorType = resolveEditorType(column, currentValue);
  return parseValueForEditor(raw, editorType, column.editorOptions, messages);
}

function parseStrictNumber(trimmed: string): number | null {
  if (!trimmed || /\s/.test(trimmed)) return null;
  let s = trimmed;
  let negative = false;
  let hasSign = false;

  if (s.startsWith('+') || s.startsWith('-')) {
    negative = s.startsWith('-');
    hasSign = true;
    s = s.slice(1);
  }

  let hasCurrency = false;
  if (/^[$€£¥]/.test(s)) {
    hasCurrency = true;
    s = s.slice(1);
  }

  if (!hasSign && (s.startsWith('+') || s.startsWith('-'))) {
    negative = s.startsWith('-');
    hasSign = true;
    s = s.slice(1);
  }

  if (s.endsWith('%')) {
    if (hasCurrency) return null;
    s = s.slice(0, -1);
  }

  const isPlain = /^(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s);
  const isGrouped = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(s);
  if (!isPlain && !isGrouped) return null;

  const num = Number(isGrouped ? s.replace(/,/g, '') : s);
  if (!Number.isFinite(num)) return null;
  if (num === 0) return 0;
  return negative ? -num : num;
}

function isRealCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function isValidCalendarDate(trimmed: string): boolean {
  const isoMatch =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(
      trimmed
    );
  if (isoMatch) {
    if (!isRealCalendarDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]))) {
      return false;
    }
    if (isoMatch[4] !== undefined) {
      const h = Number(isoMatch[4]);
      const min = Number(isoMatch[5]);
      const sec = isoMatch[6] !== undefined ? Number(isoMatch[6]) : 0;
      if (h > 23 || min > 59 || sec > 59) return false;
    }
    return true;
  }
  const ymdSlash = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(trimmed);
  if (ymdSlash) {
    return isRealCalendarDate(Number(ymdSlash[1]), Number(ymdSlash[2]), Number(ymdSlash[3]));
  }
  const mdySlash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (mdySlash) {
    return isRealCalendarDate(Number(mdySlash[3]), Number(mdySlash[1]), Number(mdySlash[2]));
  }
  return false;
}

export function parseValueForEditor(
  raw: string,
  editorType: TableEditorType,
  editorOptions?: TableColumn['editorOptions'],
  messages: TableMessages = defaultTableMessages
): { ok: true; value: unknown } | { ok: false; error: string } {
  const trimmed = raw.trim();

  if (editorType === 'number') {
    if (trimmed === '') return { ok: true, value: null };
    const num = parseStrictNumber(trimmed);
    if (num === null) {
      return { ok: false, error: (messages.invalidNumber ?? defaultTableMessages.invalidNumber)(raw) };
    }
    return { ok: true, value: num };
  }

  if (editorType === 'boolean') {
    const lower = trimmed.toLowerCase();
    if (lower === 'true' || lower === '1' || lower === 'yes') return { ok: true, value: true };
    if (lower === 'false' || lower === '0' || lower === 'no' || lower === '') {
      return { ok: true, value: false };
    }
    return { ok: false, error: (messages.invalidBoolean ?? defaultTableMessages.invalidBoolean)(raw) };
  }

  if (editorType === 'date') {
    if (trimmed === '') return { ok: true, value: '' };
    if (!isValidCalendarDate(trimmed)) {
      return { ok: false, error: (messages.invalidDate ?? defaultTableMessages.invalidDate)(raw) };
    }
    return { ok: true, value: trimmed };
  }

  if ((editorType === 'select' || editorType === 'autocomplete') && editorOptions && editorOptions.length > 0) {
    const allowed = editorOptions.map((opt) => (typeof opt === 'string' ? opt : opt.value));
    if (!allowed.includes(trimmed)) {
      return { ok: false, error: (messages.invalidOption ?? defaultTableMessages.invalidOption)(raw) };
    }
    return { ok: true, value: trimmed };
  }

  if (editorType === 'multiselect') {
    const parts = trimmed === '' ? [] : trimmed.split(',').map((s) => s.trim()).filter(Boolean);
    if (editorOptions && editorOptions.length > 0) {
      const allowed = new Set(editorOptions.map((opt) => (typeof opt === 'string' ? opt : opt.value)));
      const invalid = parts.find((p) => !allowed.has(p));
      if (invalid !== undefined) {
        return { ok: false, error: (messages.invalidOption ?? defaultTableMessages.invalidOption)(invalid) };
      }
    }
    return { ok: true, value: parts };
  }

  return { ok: true, value: raw };
}

function applySingleChange(
  target: TableRow,
  ch: TableCellChange,
  col: TableColumn | undefined
): TableRow {
  if (col && typeof col.valueSetter === 'function') {
    const res = col.valueSetter(target, ch.nextValue, col);
    if (res && typeof res === 'object') return res;
    return target;
  }
  target[ch.columnKey] = ch.nextValue;
  return target;
}

export function applyChangesToRows(
  rows: TableRow[],
  options: TableOptions,
  changes: TableCellChange[],
  mutateRows = false,
  columnsByKey?: ReadonlyMap<string, TableColumn>
): TableRow[] {
  if (changes.length === 0) return rows;
  const byRowKey = new Map<string, TableCellChange[]>();
  for (const ch of changes) {
    const list = byRowKey.get(ch.rowKey) ?? [];
    list.push(ch);
    byRowKey.set(ch.rowKey, list);
  }

  if (mutateRows) {
    rows.forEach((row, idx) => {
      const key = getTableRowKey(options, row, idx);
      const rowChanges = byRowKey.get(key);
      if (!rowChanges) return;
      let current = row;
      for (const ch of rowChanges) {
        current = applySingleChange(current, ch, columnsByKey?.get(ch.columnKey));
      }
      if (current !== row) {
        rows[idx] = current;
      }
    });
    return rows;
  }

  return rows.map((row, idx) => {
    const key = getTableRowKey(options, row, idx);
    const rowChanges = byRowKey.get(key);
    if (!rowChanges) return row;
    let copy: TableRow = { ...row };
    for (const ch of rowChanges) {
      copy = applySingleChange(copy, ch, columnsByKey?.get(ch.columnKey));
    }
    return copy;
  });
}

export function findIdentityMutatingRowKey(
  rows: TableRow[],
  options: TableOptions,
  changes: TableCellChange[],
  columnsByKey?: ReadonlyMap<string, TableColumn>
): string | null {
  if (changes.length === 0) return null;
  const byRowKey = new Map<string, TableCellChange[]>();
  for (const ch of changes) {
    const list = byRowKey.get(ch.rowKey) ?? [];
    list.push(ch);
    byRowKey.set(ch.rowKey, list);
  }
  for (let idx = 0; idx < rows.length; idx++) {
    const row = rows[idx]!;
    const rk = getTableRowKey(options, row, idx);
    const rowChanges = byRowKey.get(rk);
    if (!rowChanges) continue;
    const previewRow = applyChangesToRows(
      [row],
      { ...options, rowKey: () => rk },
      rowChanges,
      false,
      columnsByKey
    )[0]!;
    if (getTableRowKey(options, previewRow, idx) !== rk) {
      return rk;
    }
  }
  return null;
}

export function invertChanges(changes: TableCellChange[]): TableCellChange[] {
  return changes.map((ch) => ({
    ...ch,
    previousValue: ch.nextValue,
    nextValue: ch.previousValue,
  }));
}

export function parseTsvClipboard(text: string): string[][] {
  if (!text) return [];
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  let atCellStart = true;
  let endedWithNewline = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i]!;
    endedWithNewline = false;

    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (atCellStart && ch === '"') {
      inQuotes = true;
      atCellStart = false;
      continue;
    }

    if (ch === '\t') {
      row.push(cell);
      cell = '';
      atCellStart = true;
      continue;
    }

    if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      atCellStart = true;
      endedWithNewline = true;
      continue;
    }

    cell += ch;
    atCellStart = false;
  }

  if (!endedWithNewline) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

function formatTsvCell(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  const str = cell instanceof Date ? cell.toISOString() : String(cell);
  if (/[\t\n\r"]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeGridToTsv(grid: unknown[][]): string {
  return grid
    .map((row) => row.map(formatTsvCell).join('\t'))
    .join('\n');
}

export function computeSelectionSummary(values: unknown[]): TableSelectionSummary {
  let numericCount = 0;
  let sum = 0;
  let min: number | null = null;
  let max: number | null = null;

  for (const val of values) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      numericCount += 1;
      sum += val;
      if (min === null || val < min) min = val;
      if (max === null || val > max) max = val;
    }
  }

  return {
    cellCount: values.length,
    numericCount,
    sum,
    avg: numericCount > 0 ? sum / numericCount : 0,
    min,
    max,
  };
}

/**
 * Dedicated editing undo/redo stack for @pallattu/table,
 * independent from any studio layout history.
 */
export class EditHistoryStack {
  private past: TableCellChange[][] = [];
  private future: TableCellChange[][] = [];
  private maxDepth: number;

  constructor(maxDepth = 100) {
    this.maxDepth = maxDepth;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  push(batch: TableCellChange[]): void {
    if (batch.length === 0) return;
    this.past.push(batch);
    if (this.past.length > this.maxDepth) {
      this.past.shift();
    }
    this.future = [];
  }

  undo(): TableCellChange[] | null {
    const batch = this.past.pop();
    if (!batch) return null;
    this.future.push(batch);
    return invertChanges(batch);
  }

  redo(): TableCellChange[] | null {
    const batch = this.future.pop();
    if (!batch) return null;
    this.past.push(batch);
    return batch;
  }

  pruneRowKeys(removedKeys: ReadonlySet<string>): void {
    if (removedKeys.size === 0) return;
    const filterStack = (stack: TableCellChange[][]): TableCellChange[][] =>
      stack
        .map((batch) => batch.filter((ch) => !removedKeys.has(ch.rowKey)))
        .filter((batch) => batch.length > 0);
    this.past = filterStack(this.past);
    this.future = filterStack(this.future);
  }

  clear(): void {
    this.past = [];
    this.future = [];
  }
}
