import { buildTablePrintHtml as buildRawPrintHtml, toCsv } from './csv.js';
import type { ResolvedTableMessages } from './messages.js';
import { PIVOT_SUBTOTAL_FIELD } from './pivot-engine.js';
import type {
  TableColumn,
  TableConditionalFormatRule,
  TableCsvExportOptions,
  TableOptions,
  TablePartialRemoteExportInfo,
  TablePrintExportOptions,
  TableRow,
  TableXlsxExportOptions,
} from './types.js';
import { toXlsx } from './xlsx.js';

export interface TableRemoteExportState {
  isRemote: true;
  initialized: boolean;
  hasError: boolean;
  totalRows: number;
  loadedRows: TableRow[];
  hasActiveFilters: boolean;
  selectionMode: 'explicit' | 'allMatching';
  selectedCount: number;
  selectedCountExact: boolean;
  explicitSelectedKeyCount: number;
}

export interface TableExportContext {
  getOptions: () => TableOptions;
  getMessages: () => ResolvedTableMessages;
  getVisibleColumns: () => TableColumn[];
  getSelectedRows: () => TableRow[];
  getProcessedRows: () => TableRow[];
  isPivotActive: () => boolean;
  getConditionalFormats?: () => TableConditionalFormatRule[];
  getRemoteExportState?: () => TableRemoteExportState | null;
  reportExportWarning?: (message: string) => void;
}

function buildPartialRemoteInfo(
  remote: TableRemoteExportState,
  scope: 'filtered' | 'selected' | 'all',
  rows: TableRow[]
): TablePartialRemoteExportInfo | null {
  if (scope === 'selected') {
    const loadedRows = rows.length;
    if (remote.selectionMode === 'allMatching') {
      const expectedRows = remote.selectedCount;
      const incomplete =
        !remote.initialized ||
        remote.hasError ||
        !remote.selectedCountExact ||
        loadedRows < expectedRows;
      if (!incomplete) return null;
      return {
        scope,
        loadedRows,
        expectedRows,
        missingRows: Math.max(0, expectedRows - loadedRows),
        reason: 'unloaded-blocks',
      };
    }
    const expectedRows = remote.explicitSelectedKeyCount;
    if (loadedRows < expectedRows) {
      return {
        scope,
        loadedRows,
        expectedRows,
        missingRows: Math.max(0, expectedRows - loadedRows),
        reason: 'evicted-selection',
      };
    }
    return null;
  }

  const loadedRows = remote.loadedRows.length;
  if (scope === 'all' && remote.hasActiveFilters) {
    const expectedRows = Math.max(remote.totalRows, loadedRows);
    return {
      scope,
      loadedRows,
      expectedRows,
      missingRows: Math.max(0, expectedRows - loadedRows),
      reason: 'remote-all-unavailable',
    };
  }

  const expectedRows = remote.totalRows;
  const incomplete = !remote.initialized || remote.hasError || loadedRows < expectedRows;
  if (!incomplete) return null;
  return {
    scope,
    loadedRows,
    expectedRows,
    missingRows: Math.max(0, expectedRows - loadedRows),
    reason: 'unloaded-blocks',
  };
}

function formatPartialRemoteMessage(
  messages: ResolvedTableMessages,
  locale: string | undefined,
  info: TablePartialRemoteExportInfo,
  forWarning: boolean
): string {
  if (info.reason === 'remote-all-unavailable' && !forWarning) {
    return messages.partialRemoteAllUnavailable;
  }
  const loaded = info.loadedRows.toLocaleString(locale);
  const expected = info.expectedRows.toLocaleString(locale);
  return forWarning
    ? messages.partialRemoteExportWarning(loaded, expected)
    : messages.partialRemoteExportDeclined(loaded, expected);
}

function resolveScopedRowsWithRemoteCheck(
  ctx: TableExportContext,
  scope: 'filtered' | 'selected' | 'all',
  remoteOpts?: {
    allowPartialRemote?: boolean;
    onPartialRemoteExport?: (info: TablePartialRemoteExportInfo) => void;
  }
): { rows: TableRow[]; warningBanner?: string } {
  const remote = ctx.getRemoteExportState?.();
  if (!remote) {
    if (scope === 'selected') return { rows: ctx.getSelectedRows() };
    if (scope === 'all') return { rows: ctx.getOptions().rows };
    return { rows: ctx.getProcessedRows() };
  }

  const rows = scope === 'selected' ? ctx.getSelectedRows() : remote.loadedRows;
  const partialInfo = buildPartialRemoteInfo(remote, scope, rows);
  if (partialInfo) {
    const messages = ctx.getMessages();
    const locale = ctx.getOptions().locale;
    if (!remoteOpts?.allowPartialRemote) {
      throw new Error(formatPartialRemoteMessage(messages, locale, partialInfo, false));
    }
    remoteOpts.onPartialRemoteExport?.(partialInfo);
    return {
      rows,
      warningBanner:
        partialInfo.reason === 'remote-all-unavailable'
          ? messages.partialRemoteAllUnavailable
          : formatPartialRemoteMessage(messages, locale, partialInfo, true),
    };
  }
  return { rows };
}

function triggerFileDownload(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Exports scoped table rows as RFC-4180 CSV text. */
export function exportTableCsv(
  ctx: TableExportContext,
  options?: TableCsvExportOptions
): string {
  const { rows } = resolveScopedRowsWithRemoteCheck(ctx, options?.scope ?? 'filtered', options);
  return toCsv(rows, ctx.getVisibleColumns(), {
    escapeFormulas: options?.escapeFormulas ?? true,
  });
}

/** Triggers a browser CSV file download for the current filtered rows. */
export function downloadTableCsv(ctx: TableExportContext): void {
  try {
    const csv = exportTableCsv(ctx);
    const filename = ctx.getOptions().exportFilename ?? 'pallattu-table.csv';
    triggerFileDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    ctx.reportExportWarning?.(message);
  }
}

/** Exports scoped table rows into an OpenXML XLSX byte buffer. */
export function exportTableXlsx(
  ctx: TableExportContext,
  options?: TableXlsxExportOptions
): Uint8Array {
  const { rows: baseRows } = resolveScopedRowsWithRemoteCheck(
    ctx,
    options?.scope ?? 'filtered',
    options
  );
  const rows = ctx.isPivotActive()
    ? baseRows.filter((row) => !row[PIVOT_SUBTOTAL_FIELD])
    : baseRows;
  return toXlsx(rows, ctx.getVisibleColumns(), {
    sheetName: options?.sheetName ?? ctx.getMessages().exportTitle,
    includeTotals: options?.includeTotals ?? Boolean(ctx.getOptions().pinnedTotals),
    escapeFormulas: options?.escapeFormulas ?? true,
    freezeHeader: options?.freezeHeader,
    autoFilter: options?.autoFilter,
    columnWidths: options?.columnWidths,
    conditionalFormats: options?.conditionalFormats ?? ctx.getConditionalFormats?.(),
  });
}

/** Exports XLSX bytes and triggers a browser file download when DOM URLs are available. */
export function downloadTableXlsx(
  ctx: TableExportContext,
  filename = 'pallattu-table.xlsx',
  options?: TableXlsxExportOptions
): Uint8Array {
  const bytes = exportTableXlsx(ctx, options);
  if (typeof document !== 'undefined' && typeof URL !== 'undefined') {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    triggerFileDownload(
      new Blob([copy], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      filename
    );
  }
  return bytes;
}

/** Builds accessible print-ready HTML for the requested row scope. */
export function buildTablePrintHtmlForScope(
  ctx: TableExportContext,
  title = ctx.getMessages().exportTitle,
  scope: 'filtered' | 'selected' | 'all' = 'filtered',
  options?: TablePrintExportOptions
): string {
  const { rows, warningBanner } = resolveScopedRowsWithRemoteCheck(ctx, scope, options);
  return buildRawPrintHtml(rows, ctx.getVisibleColumns(), title, warningBanner);
}
