import type { ResolvedTableMessages } from './messages.js';
import { resolvePivotQueryFields } from './remote-pivot-helpers.js';
import type { RemoteQueryParams, RemoteRowModel } from './remote-row-model.js';
import type { DisplayRow } from './row-model.js';
import type {
  TableColumn,
  TableColumnFilter,
  TableFilterExpression,
  TablePivotConfig,
  TableRemoteGroupRow,
  TableRow,
  TableSelectionEligibility,
  TableSort,
} from './types.js';

export interface RemoteExpandedGroupSpan {
  path: string[];
  startDisplayIndex: number;
  firstChildIndex: number;
  count: number;
}

type SparseDisplaySegment =
  | {
      kind: 'explicit';
      startDisplayIndex: number;
      endDisplayExclusive: number;
      entries: DisplayRow[];
    }
  | {
      kind: 'loadingSpan';
      startDisplayIndex: number;
      endDisplayExclusive: number;
      startDataIndex: number;
    };

type MaterializedVisitor = (
  callback: (entry: DisplayRow, displayIndex: number) => void | boolean
) => void;

const sparseMaterializedVisitors = new WeakMap<DisplayRow[], MaterializedVisitor>();

export function isSparseRemoteDisplayRows(rows: DisplayRow[]): boolean {
  return Boolean((rows as { isSparseRemote?: boolean }).isSparseRemote) || sparseMaterializedVisitors.has(rows);
}

/**
 * Iterates over materialized rows (`group` and loaded `data` entries) without scanning
 * unloaded remote placeholders. Returning `false` from `callback` stops traversal early.
 */
export function forEachMaterializedDisplayRow(
  rows: DisplayRow[],
  callback: (entry: DisplayRow, displayIndex: number) => void | boolean
): void {
  const visitor = sparseMaterializedVisitors.get(rows);
  if (visitor) {
    visitor(callback);
    return;
  }
  for (let i = 0; i < rows.length; i++) {
    const entry = rows[i];
    if (!entry) continue;
    if (callback(entry, i) === false) break;
  }
}

export function findMaterializedDisplayRowIndex(
  rows: DisplayRow[],
  predicate: (entry: DisplayRow, displayIndex: number) => boolean
): number {
  let found = -1;
  forEachMaterializedDisplayRow(rows, (entry, displayIndex) => {
    if (predicate(entry, displayIndex)) {
      found = displayIndex;
      return false;
    }
    return true;
  });
  return found;
}

export function findMaterializedDisplayRow(
  rows: DisplayRow[],
  predicate: (entry: DisplayRow, displayIndex: number) => boolean
): DisplayRow | undefined {
  let found: DisplayRow | undefined;
  forEachMaterializedDisplayRow(rows, (entry) => {
    if (predicate(entry, -1)) {
      found = entry;
      return false;
    }
    return true;
  });
  return found;
}

function createSparseProxy(
  totalLength: number,
  getAt: (index: number) => DisplayRow | undefined,
  visitMaterialized: MaterializedVisitor
): DisplayRow[] {
  const backing: DisplayRow[] = [];
  const sliceRange = (start?: number, end?: number): DisplayRow[] => {
    const from =
      start === undefined
        ? 0
        : start < 0
          ? Math.max(0, totalLength + start)
          : Math.min(totalLength, start);
    const to =
      end === undefined
        ? totalLength
        : end < 0
          ? Math.max(0, totalLength + end)
          : Math.min(totalLength, end);
    const out: DisplayRow[] = [];
    for (let i = from; i < to; i++) {
      const entry = getAt(i);
      if (entry) out.push(entry);
    }
    return out;
  };

  let proxyRef!: DisplayRow[];
  proxyRef = new Proxy(backing, {
    get(target, prop, receiver) {
      if (prop === 'length') return totalLength;
      if (prop === 'isSparseRemote') return true;
      if (prop === 'slice') return sliceRange;
      if (prop === 'findIndex') {
        return (pred: (entry: DisplayRow, index: number) => boolean) =>
          findMaterializedDisplayRowIndex(proxyRef, pred);
      }
      if (prop === 'find') {
        return (pred: (entry: DisplayRow, index: number) => boolean) =>
          findMaterializedDisplayRow(proxyRef, pred);
      }
      if (prop === 'forEach') {
        return (cb: (entry: DisplayRow, index: number) => void) => {
          forEachMaterializedDisplayRow(proxyRef, (entry, idx) => {
            cb(entry, idx);
          });
        };
      }
      if (typeof prop === 'string') {
        const idx = Number(prop);
        if (Number.isInteger(idx) && idx >= 0 && idx < totalLength && String(idx) === prop) {
          return getAt(idx);
        }
      }
      return Reflect.get(target, prop, receiver);
    },
  });

  sparseMaterializedVisitors.set(proxyRef, visitMaterialized);
  return proxyRef;
}

export function buildRemoteQueryParams(state: {
  columnFilterValues: Map<string, TableColumnFilter>;
  groupBy: string | string[] | undefined;
  columns: TableColumn[];
  sorts: TableSort[];
  searchQuery: string;
  filterExpression: TableFilterExpression | null;
  pivotConfig?: TablePivotConfig | null;
  selectionEligibility?: TableSelectionEligibility;
}): RemoteQueryParams {
  const columnFilters: Record<string, TableColumnFilter> = {};
  for (const [k, v] of state.columnFilterValues.entries()) {
    columnFilters[k] = v;
  }
  const groupKeys = Array.isArray(state.groupBy)
    ? state.groupBy.filter(Boolean)
    : state.groupBy
      ? [state.groupBy]
      : undefined;
  const measures = state.columns
    .filter(
      (c): c is TableColumn & { aggFunc: 'sum' | 'avg' | 'min' | 'max' | 'count' | 'countDistinct' } =>
        typeof c.aggFunc === 'string'
    )
    .map((c) => ({ field: c.key, aggFunc: c.aggFunc }));
  const pivotFields = resolvePivotQueryFields(
    state.pivotConfig,
    groupKeys && groupKeys.length > 0 ? groupKeys : undefined,
    measures.length > 0 ? measures : undefined
  );
  return {
    sorts: state.sorts.map((s) => ({ ...s })),
    searchQuery: state.searchQuery,
    columnFilters,
    filterExpression: structuredClone(state.filterExpression),
    ...pivotFields,
    ...(state.selectionEligibility ? { selectionEligibility: structuredClone(state.selectionEligibility) } : {}),
  };
}

function stableJsonSerialize(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => stableJsonSerialize(item)).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJsonSerialize(v)}`).join(',')}}`;
}

/** Computes a deterministic signature for remote query & requested field/measure inputs. */
export function serializeRemoteQueryParams(params: RemoteQueryParams): string {
  const normalizedMeasures = params.measures
    ? [...params.measures].sort((a, b) => a.field.localeCompare(b.field) || a.aggFunc.localeCompare(b.aggFunc))
    : undefined;
  return stableJsonSerialize({
    sorts: params.sorts,
    searchQuery: params.searchQuery,
    columnFilters: params.columnFilters,
    filterExpression: params.filterExpression ?? null,
    groupKeys: params.groupKeys ?? null,
    measures: normalizedMeasures ?? null,
    pivot: params.pivot ?? null,
    selectionEligibility: params.selectionEligibility ?? null,
  });
}

function findSegmentAt(
  segments: readonly SparseDisplaySegment[],
  displayIndex: number
): SparseDisplaySegment | null {
  let lo = 0;
  let hi = segments.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const seg = segments[mid]!;
    if (displayIndex < seg.startDisplayIndex) hi = mid - 1;
    else if (displayIndex >= seg.endDisplayExclusive) lo = mid + 1;
    else return seg;
  }
  return null;
}

export function buildRemoteDisplayRows(
  remoteModel: RemoteRowModel,
  expandedRemoteGroups: Set<string>
): {
  displayRows: DisplayRow[];
  loadedRows: TableRow[];
  expandedGroupSpans: RemoteExpandedGroupSpan[];
} {
  const total = remoteModel.getTotalRows();
  let loadedRows: TableRow[] = [];
  const expandedGroupSpans: RemoteExpandedGroupSpan[] = [];

  if (remoteModel.isGrouped()) {
    const segments: SparseDisplaySegment[] = [];
    let totalDisplayLength = 0;
    let dataIdx = 0;
    const blockSize = remoteModel.getBlockSize();

    const pushExplicit = (entry: DisplayRow): void => {
      const last = segments[segments.length - 1];
      if (last && last.kind === 'explicit') {
        last.entries.push(entry);
        last.endDisplayExclusive += 1;
      } else {
        segments.push({
          kind: 'explicit',
          startDisplayIndex: totalDisplayLength,
          endDisplayExclusive: totalDisplayLength + 1,
          entries: [entry],
        });
      }
      totalDisplayLength += 1;
    };

    const pushLoadingSpan = (path: string[], firstChildIndex: number, spanLength: number): void => {
      if (spanLength <= 0) return;
      const previous = expandedGroupSpans[expandedGroupSpans.length - 1];
      if (
        previous &&
        previous.path === path &&
        previous.startDisplayIndex + previous.count === totalDisplayLength &&
        previous.firstChildIndex + previous.count === firstChildIndex
      ) {
        previous.count += spanLength;
      } else {
        expandedGroupSpans.push({
          path,
          startDisplayIndex: totalDisplayLength,
          firstChildIndex,
          count: spanLength,
        });
      }

      const lastSeg = segments[segments.length - 1];
      if (
        lastSeg &&
        lastSeg.kind === 'loadingSpan' &&
        lastSeg.endDisplayExclusive === totalDisplayLength &&
        lastSeg.startDataIndex + (lastSeg.endDisplayExclusive - lastSeg.startDisplayIndex) === dataIdx
      ) {
        lastSeg.endDisplayExclusive += spanLength;
      } else {
        segments.push({
          kind: 'loadingSpan',
          startDisplayIndex: totalDisplayLength,
          endDisplayExclusive: totalDisplayLength + spanLength,
          startDataIndex: dataIdx,
        });
      }
      totalDisplayLength += spanLength;
      dataIdx += spanLength;
    };

    const appendGroup = (group: TableRemoteGroupRow): void => {
      const isExpanded = expandedRemoteGroups.has(group.groupKey);
      const isSubgrouped = remoteModel.isGroupSubgrouped(group.path);
      const childCount = isSubgrouped
        ? remoteModel.getGroupSubgroupCount(group.path)
        : remoteModel.getGroupChildCount(group.path, group.childCount);
      pushExplicit({
        kind: 'group',
        groupKey: group.groupKey,
        label: group.label,
        depth: Math.max(0, group.path.length - 1),
        count: childCount,
        subtotals: group.aggregates ?? {},
        collapsed: !isExpanded,
      });
      if (!isExpanded) return;

      const isGroupLoading = remoteModel.isGroupLoading(group.path);
      const hasLoaded = remoteModel.hasLoadedGroupChildren(group.path);
      const slotCount = childCount > 0 ? childCount : isGroupLoading && !hasLoaded ? 1 : 0;
      if (slotCount <= 0) return;

      const blockIndices = isSubgrouped
        ? remoteModel.getLoadedGroupSubgroupBlockIndices(group.path)
        : remoteModel.getLoadedGroupChildBlockIndices(group.path);

      let cursor = 0;
      for (const blockIdx of blockIndices) {
        const blockStart = blockIdx * blockSize;
        if (blockStart >= slotCount) break;
        if (blockStart > cursor) {
          pushLoadingSpan(group.path, cursor, blockStart - cursor);
          cursor = blockStart;
        }
        if (isSubgrouped) {
          const items = remoteModel.getGroupSubgroupBlockAt(group.path, blockIdx);
          if (!items) continue;
          for (let offset = 0; offset < items.length && blockStart + offset < slotCount; offset++) {
            const subgroup = items[offset];
            if (subgroup) {
              appendGroup(subgroup);
            } else {
              pushLoadingSpan(group.path, blockStart + offset, 1);
            }
            cursor = blockStart + offset + 1;
          }
        } else {
          const rows = remoteModel.getGroupChildBlockAt(group.path, blockIdx);
          if (!rows) continue;
          for (let offset = 0; offset < rows.length && blockStart + offset < slotCount; offset++) {
            const row = rows[offset];
            if (row) {
              loadedRows.push(row);
              pushExplicit({ kind: 'data', row, dataIndex: dataIdx++ });
            } else {
              pushLoadingSpan(group.path, blockStart + offset, 1);
            }
            cursor = blockStart + offset + 1;
          }
        }
      }
      if (cursor < slotCount) {
        pushLoadingSpan(group.path, cursor, slotCount - cursor);
      }
    };

    for (const group of remoteModel.getRootGroups()) {
      appendGroup(group);
    }

    const displayRows = createSparseProxy(
      totalDisplayLength,
      (index) => {
        const seg = findSegmentAt(segments, index);
        if (!seg) return undefined;
        if (seg.kind === 'explicit') {
          return seg.entries[index - seg.startDisplayIndex];
        }
        return { kind: 'loading', dataIndex: seg.startDataIndex + (index - seg.startDisplayIndex) };
      },
      (cb) => {
        for (const seg of segments) {
          if (seg.kind !== 'explicit') continue;
          for (let offset = 0; offset < seg.entries.length; offset++) {
            if (cb(seg.entries[offset]!, seg.startDisplayIndex + offset) === false) return;
          }
        }
      }
    );

    return { displayRows, loadedRows, expandedGroupSpans };
  }

  loadedRows = remoteModel.getLoadedRows();
  const displayRows = createSparseProxy(
    total,
    (index) => {
      const row = remoteModel.getRowAt(index);
      return row ? { kind: 'data', row, dataIndex: index } : { kind: 'loading', dataIndex: index };
    },
    (cb) => {
      for (const entry of remoteModel.getLoadedRowEntries()) {
        if (entry.index >= 0 && entry.index < total) {
          if (cb({ kind: 'data', row: entry.row, dataIndex: entry.index }, entry.index) === false) {
            return;
          }
        }
      }
    }
  );

  return { displayRows, loadedRows, expandedGroupSpans };
}

export function renderRemoteErrorBanner(
  remoteBannerEl: HTMLElement,
  err: string | null,
  messages: ResolvedTableMessages,
  onRetry: () => void
): void {
  if (err) {
    remoteBannerEl.style.display = 'flex';
    remoteBannerEl.innerHTML = '';
    const msg = document.createElement('span');
    msg.textContent = messages.remoteError(err);
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'pd-btn';
    retryBtn.textContent = messages.retry;
    retryBtn.addEventListener('click', onRetry);
    remoteBannerEl.append(msg, retryBtn);
  } else {
    remoteBannerEl.style.display = 'none';
    remoteBannerEl.innerHTML = '';
  }
}
