import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import {
  buildFillDownResult,
  buildFillRightResult,
  buildSelectionTsv,
  computeTableSelectionSummary,
  resolveFillHandleCorner,
  resolveSelectedCellRange,
} from '../src/cell-range.js';
import type { DisplayRow } from '../src/row-model.js';
import {
  buildColumnRowSpanSegments,
  findCoveringRowSpanSegment,
  getCachedColumnRowSpanSegments,
} from '../src/row-spans.js';
import { createTableRowLookup, findTableDataRowByKey, type TableRuntime } from '../src/table-runtime.js';
import type { TableColumn, TableOptions, TableRow } from '../src/types.js';

describe('T5.6: Large selection lookup indexing and cached rowSpan boundaries', () => {
  it('resolves covering vertical rowSpan segments at deep indices and respects group boundaries', () => {
    const col: TableColumn = {
      key: 'dept',
      label: 'Dept',
      rowSpan: (_row, dataIndex) => (dataIndex === 0 ? 5 : dataIndex === 6 ? 4 : 1),
    };
    const rows: TableRow[] = Array.from({ length: 10 }, (_, i) => ({ id: `R-${i}`, dept: `D${i}` }));
    const displayRows: DisplayRow[] = [
      { kind: 'data', row: rows[0]!, dataIndex: 0 },
      { kind: 'data', row: rows[1]!, dataIndex: 1 },
      {
        kind: 'group',
        groupKey: 'g1',
        label: 'Break',
        depth: 0,
        count: 1,
        subtotals: {},
        collapsed: false,
      },
      { kind: 'data', row: rows[2]!, dataIndex: 2 },
      { kind: 'data', row: rows[3]!, dataIndex: 3 },
      { kind: 'data', row: rows[4]!, dataIndex: 4 },
      { kind: 'data', row: rows[5]!, dataIndex: 5 },
      { kind: 'data', row: rows[6]!, dataIndex: 6 },
      { kind: 'data', row: rows[7]!, dataIndex: 7 },
      { kind: 'data', row: rows[8]!, dataIndex: 8 },
      { kind: 'data', row: rows[9]!, dataIndex: 9 },
    ];

    const segs = buildColumnRowSpanSegments(displayRows, col);
    expect(segs.map((s) => [s.startDisplayIndex, s.endDisplayExclusive])).toEqual([
      [0, 2], // clamped by group row at displayIndex 2
      [7, 11], // row 6..9 (displayIndex 7..10)
    ]);

    expect(findCoveringRowSpanSegment(segs, 0)).toBeNull();
    expect(findCoveringRowSpanSegment(segs, 1)?.startDisplayIndex).toBe(0);
    expect(findCoveringRowSpanSegment(segs, 2)).toBeNull();
    expect(findCoveringRowSpanSegment(segs, 7)).toBeNull();
    expect(findCoveringRowSpanSegment(segs, 9)?.anchorDataIndex).toBe(6);

    const cached1 = getCachedColumnRowSpanSegments(displayRows, col);
    const cached2 = getCachedColumnRowSpanSegments(displayRows, col);
    expect(cached2).toBe(cached1);

    // Invalidates cache if col.rowSpan changes cleanly
    col.rowSpan = () => 1;
    const updated = getCachedColumnRowSpanSegments(displayRows, col);
    expect(updated).toEqual([]);
  });

  it('computes 20,000-cell summary, TSV copy, fill, and rowSpan scroll lookup quickly on 50,000 rows', () => {
    const ROW_COUNT = 50_000;
    const rows: TableRow[] = Array.from({ length: ROW_COUNT }, (_, i) => ({
      id: `R-${i}`,
      group: `G-${Math.floor(i / 4)}`,
      a: i + 1,
      b: (i % 100) + 10,
      c: i * 0.5,
      d: i % 2 === 0 ? 'Yes' : 'No',
    }));
    const columns: TableColumn[] = [
      { key: 'id', label: 'ID' },
      { key: 'group', label: 'Group', rowSpan: (_row, idx) => (idx % 4 === 0 ? 4 : 1) },
      { key: 'a', label: 'A', editable: true },
      { key: 'b', label: 'B', editable: true },
      { key: 'c', label: 'C', editable: true },
      { key: 'd', label: 'D', editable: true },
    ];
    const options: TableOptions = { rows, rowKey: 'id', columns, editable: true };
    const displayRows: DisplayRow[] = rows.map((row, dataIndex) => ({ kind: 'data', row, dataIndex }));
    const rt = {
      options,
      columns,
      remoteModel: null,
      pivotConfig: null,
      pivotResult: null,
    } as unknown as TableRuntime;

    const coords = resolveSelectedCellRange(
      [{ start: { rowKey: 'R-44900', columnKey: 'a' }, end: { rowKey: 'R-49899', columnKey: 'd' } }],
      null,
      null,
      columns,
      displayRows,
      options
    );
    expect(coords).toHaveLength(20_000);

    const t0 = performance.now();
    const lookup = createTableRowLookup(rt);
    const summary = computeTableSelectionSummary(coords, columns, lookup);
    const tsv = buildSelectionTsv(coords, columns, lookup, true);
    const fillDown = buildFillDownResult(coords, columns, options, lookup);
    const fillRight = buildFillRightResult(coords, columns, options, lookup);
    const corner = resolveFillHandleCorner(
      [{ start: { rowKey: 'R-49890', columnKey: 'a' }, end: { rowKey: 'R-49890', columnKey: 'a' } }],
      null,
      columns,
      displayRows,
      options
    );
    const segs = getCachedColumnRowSpanSegments(displayRows, columns[1]!);
    const deepAnchor = findCoveringRowSpanSegment(segs, 49_902);
    const elapsedMs = performance.now() - t0;

    expect(summary.cellCount).toBe(20_000);
    expect(fillDown.changes.length).toBeGreaterThan(14_000);
    expect(fillRight.changes.length).toBeGreaterThan(14_000);
    expect(tsv.split('\n')).toHaveLength(5_001);
    expect(corner?.cornerCell).toEqual({ rowKey: 'R-49890', columnKey: 'a' });
    expect(deepAnchor?.startDisplayIndex).toBe(49_900);
    expect(findTableDataRowByKey(rt, 'R-49999')?.index).toBe(49_999);
    expect(elapsedMs).toBeLessThan(1_000);
  });
});
