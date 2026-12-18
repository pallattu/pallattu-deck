import type {
  TableColumn,
  TablePivotAggFunc,
  TablePivotConfig,
  TableRemoteBlockRequest,
  TableRemoteBlockResult,
  TableRemoteGroupRow,
  TableRemoteMeasureSpec,
  TableRemotePivotMetadata,
  TableRemoteRowSource,
  TableRow,
} from './types.js';

export interface TableRemotePivotRequestPayload extends TableRemoteBlockRequest {
  [key: string]: unknown;
}

export interface TableRemotePivotTransportLike {
  getRows: (request: TableRemotePivotRequestPayload) => Promise<unknown>;
  getDistinctValues?: TableRemoteRowSource['getDistinctValues'];
  blockSize?: number;
  maxCachedBlocks?: number;
}

export interface BuildRemotePivotRequestOptions {
  defaultGroupKeys?: string[];
  defaultMeasures?: TableRemoteMeasureSpec[];
  defaultPivot?: TableRemotePivotMetadata;
}

export interface RemotePivotColumnOptions {
  keySeparator?: string;
  formatColumnKey?: (pivotValue: string, measure: TableRemoteMeasureSpec) => string;
  formatColumnLabel?: (pivotValue: string, measure: TableRemoteMeasureSpec) => string;
  columnWidth?: number;
  align?: 'left' | 'center' | 'right';
}

export interface RemotePivotRowSourceOptions {
  /** Existing transport adapter (such as createHttpRemotePivotSource from `@pallattu/transport`) or custom host adapter. */
  transport?: TableRemotePivotTransportLike;
  /** Alternative host callback when not passing a transport object directly. */
  fetchRows?: (request: TableRemotePivotRequestPayload) => Promise<unknown>;
  getDistinctValues?: TableRemoteRowSource['getDistinctValues'];
  blockSize?: number;
  maxCachedBlocks?: number;
  defaultGroupKeys?: string[];
  defaultMeasures?: TableRemoteMeasureSpec[];
  defaultPivot?: TableRemotePivotMetadata;
  transformRequest?: (request: TableRemotePivotRequestPayload) => TableRemotePivotRequestPayload;
  mapResponse?: (raw: unknown, request: TableRemotePivotRequestPayload) => TableRemoteBlockResult;
  onPivotMetadataChange?: (pivot: TableRemotePivotMetadata) => void;
}

const VALID_AGG_FUNCS = new Set<TablePivotAggFunc>([
  'sum',
  'avg',
  'min',
  'max',
  'count',
  'countDistinct',
]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeFiniteAggregates(raw: unknown): Record<string, number> | undefined {
  if (!isPlainRecord(raw)) return undefined;
  const out: Record<string, number> = {};
  let hasEntry = false;
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      out[key] = val;
      hasEntry = true;
    }
  }
  return hasEntry ? out : undefined;
}

function normalizePivotMetadata(raw: unknown): TableRemotePivotMetadata | undefined {
  if (!isPlainRecord(raw)) return undefined;
  const out: TableRemotePivotMetadata = {};
  if (typeof raw.pivotMode === 'boolean') {
    out.pivotMode = raw.pivotMode;
  }
  if (Array.isArray(raw.pivotCols)) {
    out.pivotCols = raw.pivotCols.map((c) => String(c)).filter(Boolean);
  }
  if (Array.isArray(raw.pivotValues)) {
    out.pivotValues = raw.pivotValues.map((v) => String(v));
  }
  if (out.pivotMode === undefined && !out.pivotCols && !out.pivotValues) {
    return undefined;
  }
  return out;
}

function normalizeRemoteGroupRows(raw: unknown): TableRemoteGroupRow[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const groups: TableRemoteGroupRow[] = [];
  for (const entry of raw) {
    if (!isPlainRecord(entry)) continue;
    const rawPath = Array.isArray(entry.path)
      ? entry.path.map((segment) => String(segment))
      : typeof entry.groupKey === 'string' && entry.groupKey.length > 0
        ? [entry.groupKey]
        : typeof entry.label === 'string' && entry.label.length > 0
          ? [entry.label]
          : [];
    const fallbackKey = rawPath.join(' / ');
    const groupKey =
      typeof entry.groupKey === 'string' && entry.groupKey.length > 0 ? entry.groupKey : fallbackKey;
    const fallbackLabel = rawPath.length > 0 ? rawPath[rawPath.length - 1]! : groupKey;
    const label =
      typeof entry.label === 'string' && entry.label.length > 0 ? entry.label : fallbackLabel;
    const childCount =
      typeof entry.childCount === 'number' && Number.isFinite(entry.childCount)
        ? Math.max(0, Math.floor(entry.childCount))
        : 0;
    const aggregates = normalizeFiniteAggregates(entry.aggregates);
    groups.push({
      groupKey,
      label,
      path: rawPath,
      childCount,
      ...(aggregates ? { aggregates } : {}),
    });
  }
  return groups;
}

function mergePivotMetadata(
  defaults: TableRemotePivotMetadata | undefined,
  requested: TableRemotePivotMetadata | undefined
): TableRemotePivotMetadata | undefined {
  if (!defaults && !requested) return undefined;
  const merged: TableRemotePivotMetadata = {};
  const pivotMode = requested?.pivotMode ?? defaults?.pivotMode;
  if (pivotMode !== undefined) {
    merged.pivotMode = pivotMode;
  }
  const pivotCols = requested?.pivotCols ?? defaults?.pivotCols;
  if (pivotCols) {
    merged.pivotCols = [...pivotCols];
  }
  const pivotValues = requested?.pivotValues ?? defaults?.pivotValues;
  if (pivotValues) {
    merged.pivotValues = [...pivotValues];
  }
  return merged;
}

/**
 * Converts optional `TablePivotConfig` + grouping/measure options into clean,
 * cloned remote query request properties for transport adapters.
 */
export function resolvePivotQueryFields(
  pivotConfig: TablePivotConfig | null | undefined,
  fallbackGroupKeys?: string[],
  fallbackMeasures?: TableRemoteMeasureSpec[]
): {
  groupKeys?: string[];
  measures?: TableRemoteMeasureSpec[];
  pivot?: TableRemotePivotMetadata;
} {
  if (!pivotConfig?.enabled) {
    return {
      ...(fallbackGroupKeys && fallbackGroupKeys.length > 0 ? { groupKeys: [...fallbackGroupKeys] } : {}),
      ...(fallbackMeasures && fallbackMeasures.length > 0
        ? { measures: fallbackMeasures.map((m) => ({ ...m })) }
        : {}),
    };
  }

  const resolvedGroupKeys =
    fallbackGroupKeys && fallbackGroupKeys.length > 0
      ? [...fallbackGroupKeys]
      : pivotConfig.rowFields.filter(Boolean);

  const pivotMeasures: TableRemoteMeasureSpec[] = [];
  for (const val of pivotConfig.values ?? []) {
    if (val.field && VALID_AGG_FUNCS.has(val.aggFunc)) {
      pivotMeasures.push({ field: val.field, aggFunc: val.aggFunc });
    }
  }
  const resolvedMeasures =
    pivotMeasures.length > 0
      ? pivotMeasures
      : fallbackMeasures && fallbackMeasures.length > 0
        ? fallbackMeasures.map((m) => ({ ...m }))
        : undefined;

  return {
    ...(resolvedGroupKeys.length > 0 ? { groupKeys: resolvedGroupKeys } : {}),
    ...(resolvedMeasures ? { measures: resolvedMeasures } : {}),
    pivot: {
      pivotMode: true,
      pivotCols: [...pivotConfig.columnFields.filter(Boolean)],
    },
  };
}

/**
 * Normalizes a `TableRemoteBlockRequest` into a structurally compatible payload for
 * host transport adapters such as `@pallattu/transport`'s `createHttpRemotePivotSource`.
 */
export function buildRemotePivotRequest(
  request: TableRemoteBlockRequest,
  options: BuildRemotePivotRequestOptions = {}
): TableRemotePivotRequestPayload {
  const groupKeys =
    request.groupKeys && request.groupKeys.length > 0
      ? [...request.groupKeys]
      : options.defaultGroupKeys && options.defaultGroupKeys.length > 0
        ? [...options.defaultGroupKeys]
        : undefined;

  const groupPath = request.groupPath
    ? [...request.groupPath]
    : groupKeys && groupKeys.length > 0
      ? []
      : undefined;

  const measures =
    request.measures && request.measures.length > 0
      ? request.measures.map((m) => ({ ...m }))
      : options.defaultMeasures && options.defaultMeasures.length > 0
        ? options.defaultMeasures.map((m) => ({ ...m }))
        : undefined;

  const pivot = mergePivotMetadata(options.defaultPivot, request.pivot);

  return {
    startRow: request.startRow,
    endRow: request.endRow,
    sorts: request.sorts.map((s) => ({ ...s })),
    searchQuery: request.searchQuery,
    columnFilters: { ...request.columnFilters },
    ...(request.filterExpression !== undefined
      ? { filterExpression: structuredClone(request.filterExpression) }
      : {}),
    ...(groupKeys ? { groupKeys } : {}),
    ...(groupPath ? { groupPath } : {}),
    ...(measures ? { measures } : {}),
    ...(pivot ? { pivot } : {}),
    ...(request.selectionEligibility
      ? { selectionEligibility: structuredClone(request.selectionEligibility) }
      : {}),
    ...(request.signal ? { signal: request.signal } : {}),
  };
}

/**
 * Defensively normalizes a host or transport response into a validated `TableRemoteBlockResult`,
 * preserving remote group descriptors, grand aggregates, and returned pivot column metadata.
 */
export function normalizeRemotePivotResult(
  raw: unknown,
  _request?: TableRemoteBlockRequest
): TableRemoteBlockResult {
  const record = isPlainRecord(raw) ? raw : {};
  const rows: TableRow[] = Array.isArray(record.rows)
    ? record.rows.filter((row): row is TableRow => isPlainRecord(row))
    : [];
  const groups = normalizeRemoteGroupRows(record.groups);
  const aggregates = normalizeFiniteAggregates(record.aggregates);
  const pivot = normalizePivotMetadata(record.pivot);

  const fallbackTotal = groups && rows.length === 0 ? groups.length : rows.length;
  const totalRows =
    typeof record.totalRows === 'number' && Number.isFinite(record.totalRows)
      ? Math.max(0, Math.floor(record.totalRows))
      : fallbackTotal;

  const selectableTotalRows =
    typeof record.selectableTotalRows === 'number' && Number.isFinite(record.selectableTotalRows)
      ? Math.max(0, Math.min(totalRows, Math.floor(record.selectableTotalRows)))
      : undefined;

  return {
    rows,
    totalRows,
    ...(selectableTotalRows !== undefined ? { selectableTotalRows } : {}),
    ...(groups !== undefined ? { groups } : {}),
    ...(aggregates !== undefined ? { aggregates } : {}),
    ...(pivot !== undefined ? { pivot } : {}),
  };
}

/**
 * Builds dynamic pivoted column definitions from server-returned `TableRemotePivotMetadata`
 * while keeping the table's base dimension columns intact.
 */
export function createRemotePivotColumnDefs(
  baseColumns: TableColumn[],
  pivot: TableRemotePivotMetadata | null | undefined,
  measures: TableRemoteMeasureSpec[] = [],
  options: RemotePivotColumnOptions = {}
): TableColumn[] {
  const result = baseColumns.map((col) => ({ ...col }));
  if (!pivot?.pivotMode || !pivot.pivotValues || pivot.pivotValues.length === 0) {
    return result;
  }

  const sep = options.keySeparator ?? '::';
  const align = options.align ?? 'right';
  const width = options.columnWidth ?? 120;
  const activeMeasures: TableRemoteMeasureSpec[] =
    measures.length > 0 ? measures : [{ field: 'value', aggFunc: 'sum' }];
  const multiMeasure = activeMeasures.length > 1;

  for (const pivotValue of pivot.pivotValues) {
    for (const measure of activeMeasures) {
      const key = options.formatColumnKey
        ? options.formatColumnKey(pivotValue, measure)
        : measures.length > 0
          ? `${pivotValue}${sep}${measure.field}`
          : pivotValue;
      const label = options.formatColumnLabel
        ? options.formatColumnLabel(pivotValue, measure)
        : multiMeasure
          ? `${measure.field} (${measure.aggFunc})`
          : pivotValue;
      result.push({
        key,
        label,
        width,
        align,
        filterType: 'number',
        valueFormat: 'number',
        aggFunc: measure.aggFunc,
        ...(multiMeasure ? { group: [pivotValue] } : {}),
      });
    }
  }

  return result;
}

/**
 * Creates a `TableRemoteRowSource` that bridges `@pallattu/table` (via `RemoteRowModel`)
 * with host-provided transport adapters such as `createHttpRemotePivotSource` from `@pallattu/transport`.
 */
export function createRemotePivotRowSource(
  options: RemotePivotRowSourceOptions
): TableRemoteRowSource {
  const transport = options.transport;
  const fetcher = options.fetchRows ?? (transport ? (req: TableRemotePivotRequestPayload) => transport.getRows(req) : null);
  if (!fetcher) {
    throw new Error('createRemotePivotRowSource requires either `transport` or `fetchRows`.');
  }

  let lastPivotSignature = '';

  const blockSize = options.blockSize ?? transport?.blockSize;
  const maxCachedBlocks = options.maxCachedBlocks ?? transport?.maxCachedBlocks;
  const getDistinctValues = options.getDistinctValues ?? transport?.getDistinctValues;

  return {
    ...(blockSize !== undefined ? { blockSize } : {}),
    ...(maxCachedBlocks !== undefined ? { maxCachedBlocks } : {}),
    ...(getDistinctValues ? { getDistinctValues } : {}),
    getRows: async (request: TableRemoteBlockRequest): Promise<TableRemoteBlockResult> => {
      const basePayload = buildRemotePivotRequest(request, {
        defaultGroupKeys: options.defaultGroupKeys,
        defaultMeasures: options.defaultMeasures,
        defaultPivot: options.defaultPivot,
      });
      const finalPayload = options.transformRequest
        ? options.transformRequest(basePayload)
        : basePayload;

      const raw = await fetcher(finalPayload);
      const normalized = options.mapResponse
        ? options.mapResponse(raw, finalPayload)
        : normalizeRemotePivotResult(raw, finalPayload);

      if (normalized.pivot && options.onPivotMetadataChange) {
        const sig = JSON.stringify(normalized.pivot);
        if (sig !== lastPivotSignature) {
          lastPivotSignature = sig;
          options.onPivotMetadataChange({
            ...(normalized.pivot.pivotMode !== undefined ? { pivotMode: normalized.pivot.pivotMode } : {}),
            ...(normalized.pivot.pivotCols ? { pivotCols: [...normalized.pivot.pivotCols] } : {}),
            ...(normalized.pivot.pivotValues ? { pivotValues: [...normalized.pivot.pivotValues] } : {}),
          });
        }
      }

      return normalized;
    },
  };
}
