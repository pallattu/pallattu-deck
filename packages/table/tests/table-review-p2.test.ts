import { describe, expect, it } from 'vitest';
import { PIVOT_KEY_FIELD } from '../src/pivot-engine.js';
import type { TableCoordinatorHooks, TableRuntime } from '../src/table-runtime.js';
import { focusTableDisplayIndex } from '../src/table-view-coordinator.js';

describe('Table review P2 regressions', () => {
  it('TB38: focusTableDisplayIndex resolves display row keys for pivot/data rows and valid visible columns', () => {
    const columns = [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name' },
      { key: 'amount', label: 'Amount' },
    ];
    const row0 = { [PIVOT_KEY_FIELD]: 'pv-emea', id: 'EMEA', name: 'EMEA Total', amount: 400 };
    const row1 = { id: 'r-2', name: 'Row 2', amount: 200 };

    const rt = {
      options: {
        rows: [row0, row1],
        rowKey: 'id',
        columns,
      },
      columns,
      columnOrder: ['id', 'name', 'amount'],
      hiddenColumns: new Set(['id']),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map(),
      displayRows: [
        { kind: 'data', row: row0, dataIndex: 0 },
        { kind: 'data', row: row1, dataIndex: 1 },
      ],
      focusedDisplayIndex: -1,
      focusedRowKey: null,
      activeCell: { rowKey: 'stale', columnKey: 'id' },
      rangeAnchor: null,
      cellRanges: [],
      pivotConfig: { enabled: true, rows: ['region'], columns: [], values: [{ key: 'amount', agg: 'sum' }] },
      pivotResult: {
        columns: [
          { key: 'name', label: 'Name' },
          { key: 'amount', label: 'Amount' },
        ],
        rows: [row0],
        grandTotals: {},
        rowCount: 1,
        pivotColumnCount: 0,
      },
    } as unknown as TableRuntime;

    let rendered = 0;
    let ensuredRow = -1;
    let summaryUpdates = 0;
    const hooks = {
      updateSelectionSummary: () => {
        summaryUpdates += 1;
      },
      ensureRowVisible: (idx: number) => {
        ensuredRow = idx;
      },
      renderVisibleRows: () => {
        rendered += 1;
      },
    } as unknown as TableCoordinatorHooks;

    focusTableDisplayIndex(rt, hooks, 0, false);

    expect(rt.focusedDisplayIndex).toBe(0);
    expect(rt.focusedRowKey).toBe('pv-emea');
    // Stale/hidden column 'id' falls back to first visible column 'name'
    expect(rt.activeCell).toEqual({ rowKey: 'pv-emea', columnKey: 'name' });
    expect(rt.cellRanges).toEqual([{ start: rt.activeCell!, end: rt.activeCell! }]);
    expect(ensuredRow).toBe(0);
    expect(summaryUpdates).toBe(1);
    expect(rendered).toBe(1);

    // Non-pivot mode: hidden column 'id' falls back to visible 'name', preserves valid 'amount'
    rt.pivotConfig = null;
    rt.activeCell = { rowKey: 'r-2', columnKey: 'id' };
    focusTableDisplayIndex(rt, hooks, 1, false);
    expect(rt.focusedRowKey).toBe('r-2');
    expect(rt.activeCell).toEqual({ rowKey: 'r-2', columnKey: 'name' });

    rt.activeCell = { rowKey: 'pv-emea', columnKey: 'amount' };
    focusTableDisplayIndex(rt, hooks, 1, false);
    expect(rt.focusedRowKey).toBe('r-2');
    expect(rt.activeCell).toEqual({ rowKey: 'r-2', columnKey: 'amount' });
  });
});
