import type { TablePivotResult } from './pivot-engine.js';
import { computeColumnAggregation, getTableRowKey } from './row-model.js';
import type {
  TableColumn,
  TableColumnFilter,
  TableFilterExpression,
  TableOptions,
  TablePivotDrillRequest,
  TablePivotDrillResult,
  TableRow,
} from './types.js';

export function isPivotDrillableColumnKey(
  pivotResult: TablePivotResult | null | undefined,
  columnKey: string
): boolean {
  if (!pivotResult?.drillMeta) return false;
  return pivotResult.drillMeta.valueMetaByColKey.has(columnKey);
}

export function buildPivotDrillRequest(params: {
  pivotResult: TablePivotResult;
  rowKey: string | null;
  columnKey: string;
  searchQuery: string;
  columnFilters: ReadonlyMap<string, TableColumnFilter>;
  filterExpression: TableFilterExpression | null;
  excludedRowKeys: Iterable<string>;
}): TablePivotDrillRequest | null {
  const { pivotResult, rowKey, columnKey } = params;
  const meta = pivotResult.drillMeta;
  if (!meta) return null;
  const valueMeta = meta.valueMetaByColKey.get(columnKey);
  if (!valueMeta) return null;

  const colFiltersObj: Record<string, TableColumnFilter> = {};
  for (const [k, v] of params.columnFilters.entries()) {
    colFiltersObj[k] = structuredClone(v);
  }
  const excludedRowKeys = Array.from(params.excludedRowKeys);

  if (rowKey === null) {
    const rawAgg = pivotResult.grandTotals[columnKey];
    return {
      kind: 'grand-total',
      rowKey: null,
      columnKey,
      measureField: valueMeta.measureField,
      measureLabel: valueMeta.measureLabel,
      aggFunc: valueMeta.aggFunc,
      aggregateValue: typeof rawAgg === 'number' && Number.isFinite(rawAgg) ? rawAgg : null,
      rowDimensions: [],
      columnDimensions: valueMeta.columnDimensions.map((d) => ({ ...d })),
      searchQuery: params.searchQuery,
      columnFilters: colFiltersObj,
      filterExpression: structuredClone(params.filterExpression),
      excludedRowKeys,
    };
  }

  const rowMeta = meta.rowMetaByKey.get(rowKey);
  if (!rowMeta) return null;
  const pivotRow = pivotResult.rows.find((r) => r.__ptPivotKey === rowKey);
  const rawAgg = pivotRow?.[columnKey];

  return {
    kind: rowMeta.isSubtotal ? 'subtotal' : 'measure',
    rowKey,
    columnKey,
    measureField: valueMeta.measureField,
    measureLabel: valueMeta.measureLabel,
    aggFunc: valueMeta.aggFunc,
    aggregateValue: typeof rawAgg === 'number' && Number.isFinite(rawAgg) ? rawAgg : null,
    rowDimensions: rowMeta.rowDimensions.map((d) => ({ ...d })),
    columnDimensions: valueMeta.columnDimensions.map((d) => ({ ...d })),
    searchQuery: params.searchQuery,
    columnFilters: colFiltersObj,
    filterExpression: structuredClone(params.filterExpression),
    excludedRowKeys,
  };
}

export function resolveLocalPivotDrillDown(params: {
  pivotResult: TablePivotResult;
  request: TablePivotDrillRequest;
  sourceColumns: TableColumn[];
  options: TableOptions;
}): TablePivotDrillResult | null {
  const { pivotResult, request, sourceColumns, options } = params;
  const meta = pivotResult.drillMeta;
  if (!meta) return null;
  const valueMeta = meta.valueMetaByColKey.get(request.columnKey);
  if (!valueMeta) return null;

  let baseRows: TableRow[];
  if (request.rowKey === null) {
    baseRows =
      valueMeta.sliceIndex === null
        ? [...meta.filteredSourceRows]
        : [...(meta.sliceRowsByIndex.get(valueMeta.sliceIndex) ?? [])];
  } else {
    const rowMeta = meta.rowMetaByKey.get(request.rowKey);
    if (!rowMeta) return null;
    if (valueMeta.sliceIndex === null) {
      baseRows = [...rowMeta.bucketRows];
    } else {
      const sliceSet = new Set(meta.sliceRowsByIndex.get(valueMeta.sliceIndex) ?? []);
      baseRows = rowMeta.bucketRows.filter((r) => sliceSet.has(r));
    }
  }

  if (request.excludedRowKeys.length > 0) {
    const excludedSet = new Set(request.excludedRowKeys);
    baseRows = baseRows.filter((r, idx) => !excludedSet.has(getTableRowKey(options, r, idx)));
  }

  const measureCol = sourceColumns.find((c) => c.key === valueMeta.measureField);
  const recomputed =
    baseRows.length === 0
      ? null
      : computeColumnAggregation(baseRows, valueMeta.measureField, valueMeta.aggFunc, measureCol);

  return {
    request,
    rows: baseRows,
    columns: sourceColumns,
    recomputedAggregate: recomputed,
    totalRows: baseRows.length,
  };
}
