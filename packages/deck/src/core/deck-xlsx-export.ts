import {
  toMultiSheetXlsx,
  type TableColumn,
  type TableConditionalFormatRule,
  type TableRow,
  type TableXlsxSheetInput,
} from '@pallattu/table';
import type {
  DatasetRow,
  DeckConfig,
  DeckParameterValue,
  FieldSchema,
  FilterRule,
  QuerySpec,
  WidgetConfig,
} from './types.js';

export interface DeckXlsxUnsupportedWidget {
  widgetId: string;
  title: string;
  datasetId: string;
  reason: string;
}

export interface DeckXlsxPartialWidget {
  widgetId: string;
  title: string;
  datasetId: string;
  exportedRows: number;
  totalRows?: number;
  note?: string;
}

export interface DeckXlsxExportOptions {
  /** Export widgets across all pages or only the currently active page (default 'allPages'). */
  scope?: 'activePage' | 'allPages';
  /** Include a leading 'Summary' worksheet with dashboard metadata and KPI values (default true). */
  includeSummary?: boolean;
  /** Include chart widget underlying query data as worksheets (default true). */
  includeCharts?: boolean;
  /** Neutralize leading spreadsheet formula characters '=', '+', '-', '@' (default true). */
  escapeFormulas?: boolean;
  /** Default filename used by downloadXlsx(). */
  filename?: string;
  /** Policy for remote/async widgets during export: throw before writing ('error') or omit with a Summary note ('omit'). */
  remoteWidgets?: 'error' | 'omit';
  /** Optional callback notified when remote/unsupported widgets are omitted. */
  onUnsupportedWidgets?: (widgets: DeckXlsxUnsupportedWidget[]) => void;
  /** Optional pre-collected omitted widgets recorded on the Summary sheet. */
  omittedWidgets?: DeckXlsxUnsupportedWidget[];
  /** Optional pre-collected partial widgets recorded on the Summary sheet. */
  partialWidgets?: DeckXlsxPartialWidget[];
}

export interface DeckXlsxAsyncExportOptions extends DeckXlsxExportOptions {
  /** Optional host-backed loader for remote widget exports (overrides default queryAsync). */
  resolveRemoteWidget?: (ctx: {
    widget: WidgetConfig;
    spec: QuerySpec;
    filters: FilterRule[];
    signal?: AbortSignal;
  }) => Promise<{
    rows: DatasetRow[];
    schema?: FieldSchema[];
    totalRows?: number;
    partial?: boolean;
    note?: string;
  }>;
  /** Allow exporting partial remote results with a Summary disclosure note (default false). */
  allowPartial?: boolean;
  /** Optional AbortSignal forwarded to remote exports. */
  signal?: AbortSignal;
}

export interface DeckXlsxAsyncExportResult {
  bytes: Uint8Array;
  exportedWidgetIds: string[];
  skippedWidgets: DeckXlsxUnsupportedWidget[];
  partialWidgets: DeckXlsxPartialWidget[];
}

export interface DeckXlsxExportInput {
  config: DeckConfig;
  activePageId?: string | null;
  filters?: FilterRule[];
  parameters?: Record<string, DeckParameterValue>;
  queryWidget: (widget: WidgetConfig) => DatasetRow[];
  getWidgetSchema?: (widget: WidgetConfig) => FieldSchema[] | undefined;
}

export function resolveWidgetExportSpec(widget: WidgetConfig): QuerySpec | null {
  if (widget.query && widget.query.datasetId) return widget.query;
  if (widget.datasetId) return { datasetId: widget.datasetId };
  return null;
}

function inferColumnsFromRows(rows: DatasetRow[], schema?: FieldSchema[]): TableColumn[] {
  const seen = new Set<string>();
  const cols: TableColumn[] = [];

  if (schema && schema.length > 0) {
    for (const field of schema) {
      if (!field.name || seen.has(field.name)) continue;
      seen.add(field.name);
      cols.push({
        key: field.name,
        label: field.label ?? field.name,
        width: 140,
      });
    }
  }

  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (seen.has(key)) continue;
      seen.add(key);
      cols.push({
        key,
        label: key,
        width: 140,
      });
    }
  }

  if (cols.length === 0) {
    return [{ key: 'value', label: 'Value', width: 160 }];
  }
  return cols;
}

export function selectExportTargetWidgets(
  config: DeckConfig,
  scope: 'activePage' | 'allPages',
  activePageId?: string | null
): WidgetConfig[] {
  if (scope === 'activePage' && activePageId) {
    const firstPageId = config.pages?.[0]?.id;
    return config.widgets.filter((w) => (w.pageId ?? firstPageId) === activePageId);
  }
  return config.widgets;
}

/**
 * Exports a Studio dashboard into a multi-sheet `.xlsx` workbook containing an optional
 * Summary/KPI overview sheet plus individual typed worksheets for table and chart widgets.
 */
export function exportDeckToXlsx(
  input: DeckXlsxExportInput,
  options: DeckXlsxExportOptions = {}
): Uint8Array {
  const scope = options.scope ?? 'allPages';
  const includeSummary = options.includeSummary !== false;
  const includeCharts = options.includeCharts !== false;
  const escapeFormulas = options.escapeFormulas !== false;

  const targetWidgets = selectExportTargetWidgets(input.config, scope, input.activePageId);
  const omittedIds = new Set((options.omittedWidgets ?? []).map((w) => w.widgetId));
  const includedWidgets = targetWidgets.filter((w) => !omittedIds.has(w.id));
  const exportedContentWidgets = includedWidgets.filter(
    (w) =>
      w.type === 'table' ||
      (includeCharts && w.type === 'chart') ||
      (includeSummary && w.type === 'kpi')
  );
  const scopeLabel =
    scope === 'allPages'
      ? 'All pages'
      : (input.config.pages?.find((p) => p.id === input.activePageId)?.title ??
          input.activePageId ??
          'Active page');
  const sheets: TableXlsxSheetInput[] = [];

  if (includeSummary) {
    const summaryRows: TableRow[] = [
      { item: 'Dashboard', detail: input.config.title || 'Untitled Dashboard', value: '' },
      { item: 'Scope', detail: scope, value: scopeLabel },
      {
        item: 'Widgets Exported',
        detail: 'Exported workbook widgets',
        value: exportedContentWidgets.length,
      },
      {
        item: 'Active Filters',
        detail:
          (input.filters ?? []).length > 0
            ? (input.filters ?? []).map((f) => `${f.field} ${f.operator} ${String(f.value ?? '')}`).join('; ')
            : 'None',
        value: (input.filters ?? []).length,
      },
    ];

    const paramEntries = Object.entries(input.parameters ?? {});
    if (paramEntries.length > 0) {
      for (const [key, val] of paramEntries) {
        summaryRows.push({
          item: 'Parameter',
          detail: key,
          value: Array.isArray(val) ? val.join(', ') : val == null ? '' : String(val),
        });
      }
    }

    for (const omitted of options.omittedWidgets ?? []) {
      summaryRows.push({
        item: 'Omitted Remote Widget',
        detail: `${omitted.title} (${omitted.datasetId})`,
        value: omitted.reason,
      });
    }

    for (const partial of options.partialWidgets ?? []) {
      summaryRows.push({
        item: 'Partial Remote Widget',
        detail: `${partial.title} (${partial.datasetId})`,
        value:
          partial.totalRows !== undefined
            ? `${partial.exportedRows} of ${partial.totalRows} rows`
            : `${partial.exportedRows} rows (partial)`,
      });
    }

    for (const widget of includedWidgets) {
      if (widget.type !== 'kpi') continue;
      const rows = input.queryWidget(widget);
      const yField = typeof widget.options?.yField === 'string' ? widget.options.yField : '';
      const rawVal = rows[0] && yField ? rows[0][yField] : rows[0] ? Object.values(rows[0])[0] : null;
      summaryRows.push({
        item: 'KPI',
        detail: widget.title || widget.id,
        value: rawVal ?? '',
      });
    }

    sheets.push({
      name: 'Summary',
      rows: summaryRows,
      columns: [
        { key: 'item', label: 'Item', width: 160 },
        { key: 'detail', label: 'Detail', width: 240 },
        { key: 'value', label: 'Value', width: 160 },
      ],
      options: { freezeHeader: true },
    });
  }

  for (const widget of includedWidgets) {
    if (widget.type !== 'table' && !(includeCharts && widget.type === 'chart')) {
      continue;
    }
    const rows = input.queryWidget(widget);
    const configuredCols =
      widget.type === 'table' && Array.isArray(widget.options?.columns)
        ? (widget.options.columns as TableColumn[])
        : [];
    const schema = input.getWidgetSchema?.(widget);
    const columns =
      configuredCols.length > 0 ? configuredCols : inferColumnsFromRows(rows, schema);
    const conditionalFormats =
      widget.type === 'table' && Array.isArray(widget.options?.conditionalFormats)
        ? (widget.options.conditionalFormats as TableConditionalFormatRule[])
        : undefined;

    sheets.push({
      name: widget.title || widget.id,
      rows: rows as TableRow[],
      columns,
      options: {
        freezeHeader: true,
        autoFilter: true,
        includeTotals: widget.type === 'table' && Boolean(widget.options?.pinnedTotals),
        conditionalFormats,
      },
    });
  }

  return toMultiSheetXlsx(sheets, { escapeFormulas });
}

export function downloadDeckXlsxBytes(bytes: Uint8Array, filename = 'pallattu-dashboard.xlsx'): Uint8Array {
  if (typeof document !== 'undefined' && typeof URL !== 'undefined') {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return bytes;
}
