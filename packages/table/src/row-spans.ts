import { isSparseRemoteDisplayRows } from './remote-view.js';
import type { DisplayRow } from './row-model.js';
import type { TableColumn, TableRow } from './types.js';

export interface RowSpanSegment {
  startDisplayIndex: number;
  endDisplayExclusive: number;
  anchorRow: TableRow;
  anchorDataIndex: number;
}

interface CachedColumnSpans {
  rowSpanFn: NonNullable<TableColumn['rowSpan']>;
  segments: RowSpanSegment[];
}

const columnRowSpanCache = new WeakMap<DisplayRow[], Map<TableColumn, CachedColumnSpans>>();

/**
 * Scans visible display rows once per column to collect sorted vertical rowSpan
 * segments (length >= 2) clamped at non-data group or detail boundaries.
 */
export function buildColumnRowSpanSegments(
  displayRows: DisplayRow[],
  col: TableColumn
): RowSpanSegment[] {
  const rowSpanFn = col.rowSpan;
  if (typeof rowSpanFn !== 'function') return [];
  if (isSparseRemoteDisplayRows(displayRows)) return [];

  const total = displayRows.length;
  const segments: RowSpanSegment[] = [];
  let r = 0;

  while (r < total) {
    const entry = displayRows[r];
    if (!entry || entry.kind !== 'data') {
      r += 1;
      continue;
    }
    const req = Math.floor(rowSpanFn(entry.row, entry.dataIndex));
    if (req <= 1) {
      r += 1;
      continue;
    }
    let effective = 1;
    while (effective < req && r + effective < total) {
      const next = displayRows[r + effective];
      if (!next || next.kind !== 'data') break;
      effective += 1;
    }
    if (effective > 1) {
      segments.push({
        startDisplayIndex: r,
        endDisplayExclusive: r + effective,
        anchorRow: entry.row,
        anchorDataIndex: entry.dataIndex,
      });
    }
    r += effective;
  }

  return segments;
}

/** Binary-searches sorted segments for an active span covering `displayIndex`. */
export function findCoveringRowSpanSegment(
  segments: readonly RowSpanSegment[],
  displayIndex: number
): RowSpanSegment | null {
  let lo = 0;
  let hi = segments.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const seg = segments[mid]!;
    if (seg.endDisplayExclusive <= displayIndex) {
      lo = mid + 1;
    } else if (seg.startDisplayIndex >= displayIndex) {
      hi = mid - 1;
    } else {
      return seg;
    }
  }
  return null;
}

/** Returns cached vertical rowSpan boundaries for a `(displayRows, column)` pair. */
export function getCachedColumnRowSpanSegments(
  displayRows: DisplayRow[],
  col: TableColumn
): readonly RowSpanSegment[] {
  const rowSpanFn = col.rowSpan;
  if (typeof rowSpanFn !== 'function') return [];

  let perCol = columnRowSpanCache.get(displayRows);
  if (!perCol) {
    perCol = new Map<TableColumn, CachedColumnSpans>();
    columnRowSpanCache.set(displayRows, perCol);
  }
  const cached = perCol.get(col);
  if (cached && cached.rowSpanFn === rowSpanFn) {
    return cached.segments;
  }

  const segments = buildColumnRowSpanSegments(displayRows, col);
  perCol.set(col, { rowSpanFn, segments });
  return segments;
}
