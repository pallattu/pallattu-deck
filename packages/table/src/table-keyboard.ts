import { getTableRowKey, type DisplayRow } from './row-model.js';
import type { TableCellCoords, TableColumn, TableOptions, TableRow } from './types.js';

export interface TableKeyboardContext {
  scrollerEl?: HTMLElement;
  displayRows: DisplayRow[];
  editingCell: TableCellCoords | null;
  editingRowKey?: string | null;
  activeCell: TableCellCoords | null;
  rangeAnchor: TableCellCoords | null;
  focusedDisplayIndex: number;
  pageJumpCount?: number;
  options: TableOptions;
  isRtl: boolean;
  isPivotActive?: boolean;
  onDrillPivotCell?: (rowKey: string, columnKey: string) => boolean;
  getDisplayRowKey?: (row: TableRow, fallbackIndex: number) => string;
  getVisibleColumns: () => TableColumn[];
  copySelectionToTsv: (includeHeaders?: boolean) => string;
  writeClipboardText?: (text: string, focusTarget?: HTMLElement | null) => Promise<boolean>;
  pasteTsv: (text: string) => Promise<unknown>;
  clearSelectedCells?: () => Promise<boolean>;
  undoEdit: () => Promise<boolean>;
  redoEdit: () => Promise<boolean>;
  fillDown: () => Promise<boolean>;
  fillRight: () => Promise<boolean>;
  smartFillDown?: () => Promise<boolean>;
  smartFillRight?: () => Promise<boolean>;
  startCellEdit: (rowKey: string, columnKey: string, initialChar?: string) => boolean;
  cancelCellEdit?: () => void;
  ensureColumnVisible: (key: string, columns: TableColumn[]) => void;
  setCellRange: (anchor: TableCellCoords, focus: TableCellCoords) => void;
  focusDisplayIndex: (index: number, extendRange?: boolean) => void;
  toggleGroup: (groupKey: string) => void;
  isRowSelected: (rowKey: string) => boolean;
  toggleRowSelectionByKey: (rowKey: string, checked: boolean, shiftKey?: boolean) => void;
}

const IGNORED_KEYBOARD_TAGS = new Set(['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON', 'A']);
const IGNORED_KEYBOARD_CLOSEST =
  '.pt-table-header-wrap, [role="columnheader"], .pt-table-filter-row, [data-pt-detail-row="true"], [data-pt-detail-panel], button, a[href], input, select, textarea, [role="button"], [role="menuitem"], [role="checkbox"], [contenteditable="true"]';

function shouldIgnoreKeyboardTarget(target: EventTarget | null, scrollerEl?: HTMLElement): boolean {
  if (!target || typeof target !== 'object') return false;
  const tag = (target as { tagName?: string }).tagName?.toUpperCase();
  if (tag && IGNORED_KEYBOARD_TAGS.has(tag)) return true;
  if ((target as { isContentEditable?: boolean }).isContentEditable) return true;
  if (typeof Element !== 'undefined' && target instanceof Element) {
    const closestGrid = target.closest('[role="grid"]');
    if (closestGrid && scrollerEl && closestGrid !== scrollerEl) return true;
    if (target.closest(IGNORED_KEYBOARD_CLOSEST)) return true;
  }
  return false;
}

function resolveDisplayRowKey(ctx: TableKeyboardContext, row: TableRow, dataIndex: number): string {
  return ctx.getDisplayRowKey ? ctx.getDisplayRowKey(row, dataIndex) : getTableRowKey(ctx.options, row, dataIndex);
}

function resolveKeyboardActiveCell(ctx: TableKeyboardContext): TableCellCoords | null {
  const entry = ctx.focusedDisplayIndex >= 0 ? ctx.displayRows[ctx.focusedDisplayIndex] : undefined;
  if (entry && entry.kind === 'data') {
    const focusedRowKey = resolveDisplayRowKey(ctx, entry.row, entry.dataIndex);
    if (!ctx.activeCell || ctx.activeCell.rowKey !== focusedRowKey) {
      const visibleCols = ctx.getVisibleColumns();
      const currentCol = ctx.activeCell?.columnKey;
      const colKey =
        currentCol && visibleCols.some((c) => c.key === currentCol)
          ? currentCol
          : visibleCols[0]?.key;
      return colKey ? { rowKey: focusedRowKey, columnKey: colKey } : ctx.activeCell;
    }
  }
  return ctx.activeCell;
}

export function handleTablePaste(event: ClipboardEvent, ctx: TableKeyboardContext): void {
  if (ctx.editingCell || ctx.editingRowKey) return;
  if (shouldIgnoreKeyboardTarget(event.target, ctx.scrollerEl)) return;
  const text = event.clipboardData?.getData('text/plain');
  const targetCell = resolveKeyboardActiveCell(ctx);
  if (!text || !targetCell) return;
  if (
    !ctx.activeCell ||
    ctx.activeCell.rowKey !== targetCell.rowKey ||
    ctx.activeCell.columnKey !== targetCell.columnKey
  ) {
    ctx.setCellRange(targetCell, targetCell);
  }
  event.preventDefault();
  void ctx.pasteTsv(text);
}

export function handleTableKeyDown(event: KeyboardEvent, ctx: TableKeyboardContext): void {
  if (ctx.displayRows.length === 0) return;
  if (ctx.editingCell) {
    if (event.key === 'Escape' && !shouldIgnoreKeyboardTarget(event.target, ctx.scrollerEl)) {
      event.preventDefault();
      ctx.cancelCellEdit?.();
    }
    return;
  }
  if (ctx.editingRowKey) return;
  if (shouldIgnoreKeyboardTarget(event.target, ctx.scrollerEl)) return;

  const mod = event.ctrlKey || event.metaKey;
  if (mod && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    if (event.shiftKey) void ctx.redoEdit();
    else void ctx.undoEdit();
    return;
  }
  if (mod && event.key.toLowerCase() === 'y') {
    event.preventDefault();
    void ctx.redoEdit();
    return;
  }
  if (mod && event.key.toLowerCase() === 'c' && ctx.activeCell) {
    const tsv = ctx.copySelectionToTsv(event.shiftKey);
    if (tsv) {
      if (ctx.writeClipboardText) {
        void ctx.writeClipboardText(tsv, ctx.scrollerEl);
      } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(tsv).catch(() => {});
      }
    }
    return;
  }
  if (mod && event.key.toLowerCase() === 'd' && ctx.activeCell) {
    event.preventDefault();
    if (event.shiftKey && ctx.smartFillDown) void ctx.smartFillDown();
    else void ctx.fillDown();
    return;
  }
  if (mod && event.key.toLowerCase() === 'r' && ctx.activeCell) {
    event.preventDefault();
    if (event.shiftKey && ctx.smartFillRight) void ctx.smartFillRight();
    else void ctx.fillRight();
    return;
  }

  const targetCell = resolveKeyboardActiveCell(ctx);

  if ((event.key === 'Delete' || event.key === 'Backspace') && targetCell && ctx.clearSelectedCells) {
    event.preventDefault();
    if (
      !ctx.activeCell ||
      ctx.activeCell.rowKey !== targetCell.rowKey ||
      ctx.activeCell.columnKey !== targetCell.columnKey
    ) {
      ctx.setCellRange(targetCell, targetCell);
    }
    void ctx.clearSelectedCells();
    return;
  }

  if ((event.key === 'F2' || event.key === 'Enter') && targetCell) {
    const entry = ctx.displayRows[ctx.focusedDisplayIndex];
    if (
      event.key === 'Enter' &&
      ctx.isPivotActive &&
      ctx.onDrillPivotCell?.(targetCell.rowKey, targetCell.columnKey)
    ) {
      event.preventDefault();
      return;
    }
    if (!entry || entry.kind === 'data') {
      if (ctx.startCellEdit(targetCell.rowKey, targetCell.columnKey)) {
        event.preventDefault();
        return;
      }
    }
  }

  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    const visibleCols = ctx.getVisibleColumns();
    if (visibleCols.length > 0 && targetCell) {
      event.preventDefault();
      const curIdx = visibleCols.findIndex((c) => c.key === targetCell.columnKey);
      const forward = (event.key === 'ArrowRight') !== ctx.isRtl;
      const nextIdx = mod
        ? forward
          ? visibleCols.length - 1
          : 0
        : Math.max(0, Math.min(visibleCols.length - 1, curIdx + (forward ? 1 : -1)));
      const nextCell: TableCellCoords = {
        rowKey: targetCell.rowKey,
        columnKey: visibleCols[nextIdx]!.key,
      };
      ctx.ensureColumnVisible(nextCell.columnKey, visibleCols);
      if (event.shiftKey && ctx.rangeAnchor) {
        ctx.setCellRange(ctx.rangeAnchor, nextCell);
      } else {
        ctx.setCellRange(nextCell, nextCell);
      }
      return;
    }
  }

  const jump = Math.max(1, ctx.pageJumpCount ?? 10);
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    const nextIdx = mod
      ? ctx.displayRows.length - 1
      : Math.min(ctx.displayRows.length - 1, ctx.focusedDisplayIndex + 1);
    ctx.focusDisplayIndex(nextIdx, event.shiftKey);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    const nextIdx = mod ? 0 : Math.max(0, ctx.focusedDisplayIndex - 1);
    ctx.focusDisplayIndex(nextIdx, event.shiftKey);
  } else if (event.key === 'PageDown') {
    event.preventDefault();
    const nextIdx = Math.min(ctx.displayRows.length - 1, Math.max(0, ctx.focusedDisplayIndex) + jump);
    ctx.focusDisplayIndex(nextIdx, event.shiftKey);
  } else if (event.key === 'PageUp') {
    event.preventDefault();
    const nextIdx = Math.max(0, ctx.focusedDisplayIndex - jump);
    ctx.focusDisplayIndex(nextIdx, event.shiftKey);
  } else if (event.key === 'Home') {
    event.preventDefault();
    ctx.focusDisplayIndex(0, event.shiftKey);
  } else if (event.key === 'End') {
    event.preventDefault();
    ctx.focusDisplayIndex(ctx.displayRows.length - 1, event.shiftKey);
  } else if ((event.key === 'Enter' || event.key === ' ') && ctx.focusedDisplayIndex >= 0) {
    const entry = ctx.displayRows[ctx.focusedDisplayIndex];
    if (entry && entry.kind === 'group') {
      event.preventDefault();
      ctx.toggleGroup(entry.groupKey);
    } else if (event.key === ' ' && ctx.options.selectable && entry && entry.kind === 'data') {
      event.preventDefault();
      const key = resolveDisplayRowKey(ctx, entry.row, entry.dataIndex);
      ctx.toggleRowSelectionByKey(key, !ctx.isRowSelected(key), event.shiftKey);
    }
  } else if (
    !mod &&
    !event.altKey &&
    ctx.options.typeToEdit !== false &&
    targetCell &&
    event.key.length === 1 &&
    event.key !== ' '
  ) {
    const entry = ctx.displayRows[ctx.focusedDisplayIndex];
    if (!entry || entry.kind === 'data') {
      if (ctx.startCellEdit(targetCell.rowKey, targetCell.columnKey, event.key)) {
        event.preventDefault();
      }
    }
  }
}
