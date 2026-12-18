import { formatTableCellValue } from './format.js';
import type { ResolvedTableMessages } from './messages.js';
import { forEachMaterializedDisplayRow } from './remote-view.js';
import { getTableCellValue, getTableRowKey, type DisplayRow } from './row-model.js';
import type { TableColumn, TableOptions, TableRow } from './types.js';

export interface TableFindMatch {
  rowKey: string;
  columnKey: string;
  displayIndex: number;
  page?: number;
}

/** Pure zero-DOM matcher scanning formatted visible cells across display rows. */
export function computeTableFindMatches(
  query: string,
  displayRows: DisplayRow[],
  visibleCols: TableColumn[],
  options: TableOptions,
  resolveRowKey?: (row: TableRow, fallbackIndex: number) => string,
  page?: number
): TableFindMatch[] {
  if (!query) return [];
  const matches: TableFindMatch[] = [];
  const getKey = resolveRowKey ?? ((row: TableRow, idx: number) => getTableRowKey(options, row, idx));
  forEachMaterializedDisplayRow(displayRows, (entry, displayIndex) => {
    if (entry.kind !== 'data') return;
    const rowKey = getKey(entry.row, entry.dataIndex);
    for (const col of visibleCols) {
      const raw = getTableCellValue(entry.row, col);
      const text = col.format
        ? col.format(raw, entry.row)
        : col.valueFormat
          ? formatTableCellValue(raw, col.valueFormat)
          : raw === null || raw === undefined
            ? ''
            : String(raw);
      if (text.toLowerCase().includes(query)) {
        matches.push(page !== undefined ? { rowKey, columnKey: col.key, displayIndex, page } : { rowKey, columnKey: col.key, displayIndex });
      }
    }
  });
  return matches;
}

/** Scans all local paginated result pages and annotates matches with their 0-based page index. */
export function computePaginatedTableFindMatches(
  query: string,
  pageCount: number,
  getPageDisplayRows: (pageIndex: number) => DisplayRow[],
  visibleCols: TableColumn[],
  options: TableOptions,
  resolveRowKey?: (row: TableRow, fallbackIndex: number) => string
): TableFindMatch[] {
  if (!query || pageCount <= 0) return [];
  const matches: TableFindMatch[] = [];
  for (let p = 0; p < pageCount; p++) {
    const pageMatches = computeTableFindMatches(query, getPageDisplayRows(p), visibleCols, options, resolveRowKey, p);
    for (const m of pageMatches) matches.push(m);
  }
  return matches;
}

/** Formats the polite live-region string for Find position or empty state. */
export function formatTableFindAnnouncement(
  findQuery: string,
  matchCount: number,
  activeIndex: number,
  messages: ResolvedTableMessages,
  formatCount: (count: number) => string
): string {
  if (!findQuery) return '';
  if (matchCount === 0) return messages.findNoMatches;
  const displayIndex = activeIndex >= 0 ? Math.min(matchCount, activeIndex + 1) : 1;
  return messages.findPosition(formatCount(displayIndex), formatCount(matchCount));
}

/** Syncs the Find status DOM node with the current match summary. */
export function syncTableFindStatusText(
  findStatusEl: HTMLElement | null,
  findQuery: string,
  matchCount: number,
  activeIndex: number,
  messages: ResolvedTableMessages,
  formatCount: (count: number) => string
): void {
  if (!findStatusEl) return;
  findStatusEl.textContent = formatTableFindAnnouncement(
    findQuery,
    matchCount,
    activeIndex,
    messages,
    formatCount
  );
}
