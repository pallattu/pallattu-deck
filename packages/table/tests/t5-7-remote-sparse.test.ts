import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { RemoteRowModel, type RemoteQueryParams } from '../src/remote-row-model.js';
import {
  buildRemoteDisplayRows,
  findMaterializedDisplayRowIndex,
  forEachMaterializedDisplayRow,
  isSparseRemoteDisplayRows,
} from '../src/remote-view.js';
import {
  buildRowHeightLayout,
  computeDomScrollHeight,
  domScrollTopToLogical,
  logicalScrollTopToDom,
  MAX_DOM_SCROLL_HEIGHT,
} from '../src/row-heights.js';
import { computeTableFindMatches } from '../src/table-find.js';
import type { TableRow } from '../src/types.js';

describe('T5.7: Bounded work for sparse remote results', () => {
  it('represents 1,000,000 ungrouped remote rows lazily with O(loaded) iteration', async () => {
    const TOTAL = 1_000_000;
    const model = new RemoteRowModel(
      {
        blockSize: 50,
        maxCachedBlocks: 3,
        getRows: async (req) => {
          const end = Math.min(TOTAL, req.endRow);
          const rows: TableRow[] = [];
          for (let i = req.startRow; i < end; i++) {
            rows.push({ id: `R-${i}`, label: `Row ${i}` });
          }
          return { totalRows: TOTAL, rows };
        },
      },
      () => {}
    );

    const query: RemoteQueryParams = { sorts: [], searchQuery: '', columnFilters: {} };
    model.ensureRange(0, 20, query);
    model.ensureRange(950_000, 950_020, query);
    await new Promise((r) => setTimeout(r, 10));

    const t0 = performance.now();
    const { displayRows, loadedRows } = buildRemoteDisplayRows(model, new Set());
    const buildMs = performance.now() - t0;

    expect(Array.isArray(displayRows)).toBe(true);
    expect(isSparseRemoteDisplayRows(displayRows)).toBe(true);
    expect(displayRows.length).toBe(TOTAL);
    expect(loadedRows.length).toBeLessThanOrEqual(100);
    expect(buildMs).toBeLessThan(50);

    // Random-access index resolution without materializing all 1M slots
    expect(displayRows[0]).toMatchObject({ kind: 'data', dataIndex: 0, row: { id: 'R-0' } });
    expect(displayRows[500_000]).toEqual({ kind: 'loading', dataIndex: 500_000 });
    expect(displayRows[950_005]).toMatchObject({
      kind: 'data',
      dataIndex: 950_005,
      row: { id: 'R-950005' },
    });

    // Slice materializes only the requested window
    const sliced = displayRows.slice(950_000, 950_003);
    expect(sliced).toHaveLength(3);
    expect(sliced[0]).toMatchObject({ kind: 'data', row: { id: 'R-950000' } });

    // Materialized iteration and Find scan ONLY loaded entries
    let visited = 0;
    forEachMaterializedDisplayRow(displayRows, () => {
      visited += 1;
    });
    expect(visited).toBe(loadedRows.length);

    const matches = computeTableFindMatches(
      'row 950010',
      displayRows,
      [{ key: 'label', label: 'Label' }],
      { rows: [], rowKey: 'id' }
    );
    expect(matches).toEqual([{ rowKey: 'R-950010', columnKey: 'label', displayIndex: 950_010 }]);
  });

  it('represents expanded remote groups with 1,000,000 children via sparse segments', async () => {
    const TOTAL = 1_000_000;
    const model = new RemoteRowModel(
      {
        blockSize: 50,
        maxCachedBlocks: 3,
        getRows: async (req) => {
          if ((req.groupPath ?? []).length === 0) {
            return {
              totalRows: TOTAL,
              rows: [],
              groups: [
                { groupKey: 'g::All', label: 'All', path: ['All'], childCount: TOTAL },
              ],
            };
          }
          const end = Math.min(TOTAL, req.endRow);
          const rows: TableRow[] = [];
          for (let i = req.startRow; i < end; i++) {
            rows.push({ id: `G-${i}`, name: `Item ${i}` });
          }
          return { totalRows: TOTAL, rows };
        },
      },
      () => {}
    );

    const query: RemoteQueryParams = { sorts: [], searchQuery: '', columnFilters: {}, groupKeys: ['g'] };
    model.ensureRange(0, 10, query);
    await new Promise((r) => setTimeout(r, 10));
    model.ensureGroupChildren(['All'], query, 950_000, 950_020);
    await new Promise((r) => setTimeout(r, 10));

    const expanded = new Set(['g::All']);
    const t0 = performance.now();
    const { displayRows, loadedRows, expandedGroupSpans } = buildRemoteDisplayRows(model, expanded);
    const buildMs = performance.now() - t0;

    expect(buildMs).toBeLessThan(50);
    expect(displayRows.length).toBe(TOTAL + 1);
    expect(displayRows[0]).toMatchObject({ kind: 'group', groupKey: 'g::All' });
    expect(displayRows[100]).toEqual({ kind: 'loading', dataIndex: 99 });
    expect(displayRows[950_001]).toMatchObject({
      kind: 'data',
      row: { id: 'G-950000' },
      dataIndex: 950_000,
    });
    expect(loadedRows.length).toBe(50);
    expect(expandedGroupSpans.some((s) => s.firstChildIndex === 0 && s.count === 950_000)).toBe(true);

    const idx = findMaterializedDisplayRowIndex(
      displayRows,
      (e) => e.kind === 'data' && e.row.id === 'G-950010'
    );
    expect(idx).toBe(950_011);
  });

  it('bounds virtual scroll height and skips large float array allocation on sparse remote results', () => {
    const TOTAL = 1_000_000;
    const sparse = new Proxy([] as ReturnType<typeof buildRemoteDisplayRows>['displayRows'], {
      get(target, prop, receiver) {
        if (prop === 'length') return TOTAL;
        if (prop === 'isSparseRemote') return true;
        return Reflect.get(target, prop, receiver);
      },
    });

    const layout = buildRowHeightLayout({
      displayRows: sparse,
      columns: [{ key: 'id', label: 'ID', wrapText: true }],
      getColumnWidth: () => 120,
      baseRowHeight: 34,
      autoRowHeight: true,
    });

    expect(layout.variable).toBe(false);
    expect(layout.totalHeight).toBe(TOTAL * 34);
    expect(computeDomScrollHeight(layout.totalHeight)).toBe(MAX_DOM_SCROLL_HEIGHT);

    const domTop = logicalScrollTopToDom(950_000 * 34, layout.totalHeight, 320);
    const backToLogical = domScrollTopToLogical(domTop, layout.totalHeight, 320);
    expect(Math.abs(backToLogical - 950_000 * 34)).toBeLessThan(1);
    expect(domTop).toBeLessThanOrEqual(MAX_DOM_SCROLL_HEIGHT);
  });
});
