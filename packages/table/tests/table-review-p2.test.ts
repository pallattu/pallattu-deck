import { describe, expect, it } from 'vitest';
import { PIVOT_KEY_FIELD } from '../src/pivot-engine.js';
import { handleTableKeyDown, handleTablePaste, type TableKeyboardContext } from '../src/table-keyboard.js';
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

  it('TB39: handleTableKeyDown and handleTablePaste ignore non-grid interactive controls and resolve display keys', () => {
    const columns = [{ key: 'name', label: 'Name', editable: true }];
    const row = { [PIVOT_KEY_FIELD]: 'pv-row', id: 'r-1', name: 'Alpha' };
    let focusedCount = 0;
    let clearCount = 0;
    let editCount = 0;
    let pasteCount = 0;
    let toggledKey: string | null = null;

    const ctx: TableKeyboardContext = {
      displayRows: [{ kind: 'data', row, dataIndex: 0 }],
      editingCell: null,
      editingRowKey: null,
      activeCell: { rowKey: 'pv-row', columnKey: 'name' },
      rangeAnchor: { rowKey: 'pv-row', columnKey: 'name' },
      focusedDisplayIndex: 0,
      options: { rows: [row], rowKey: 'id', columns, selectable: true, editable: true },
      isRtl: false,
      getDisplayRowKey: (r) => String(r[PIVOT_KEY_FIELD] ?? r.id),
      getVisibleColumns: () => columns,
      copySelectionToTsv: () => '',
      pasteTsv: async () => {
        pasteCount += 1;
        return { applied: 0, rejected: [] };
      },
      clearSelectedCells: async () => {
        clearCount += 1;
        return true;
      },
      undoEdit: async () => false,
      redoEdit: async () => false,
      fillDown: async () => false,
      fillRight: async () => false,
      startCellEdit: () => {
        editCount += 1;
        return true;
      },
      ensureColumnVisible: () => {},
      setCellRange: () => {},
      focusDisplayIndex: () => {
        focusedCount += 1;
      },
      toggleGroup: () => {},
      isRowSelected: () => false,
      toggleRowSelectionByKey: (k) => {
        toggledKey = k;
      },
    };

    const makeKeyEvent = (key: string, target: EventTarget | null) =>
      ({
        key,
        target,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        preventDefault: () => {},
      }) as unknown as KeyboardEvent;

    for (const tagName of ['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'A']) {
      handleTableKeyDown(makeKeyEvent('ArrowDown', { tagName } as unknown as EventTarget), ctx);
      handleTableKeyDown(makeKeyEvent('Delete', { tagName } as unknown as EventTarget), ctx);
      handleTableKeyDown(makeKeyEvent('a', { tagName } as unknown as EventTarget), ctx);
      handleTablePaste(
        {
          target: { tagName } as unknown as EventTarget,
          clipboardData: { getData: () => 'Beta' },
          preventDefault: () => {},
        } as unknown as ClipboardEvent,
        ctx
      );
    }
    handleTableKeyDown(
      makeKeyEvent('ArrowDown', { tagName: 'DIV', isContentEditable: true } as unknown as EventTarget),
      ctx
    );

    expect(focusedCount).toBe(0);
    expect(clearCount).toBe(0);
    expect(editCount).toBe(0);
    expect(pasteCount).toBe(0);

    // Non-ignored grid element uses getDisplayRowKey on Space selection
    handleTableKeyDown(makeKeyEvent(' ', { tagName: 'DIV' } as unknown as EventTarget), ctx);
    expect(toggledKey).toBe('pv-row');
  });
});
