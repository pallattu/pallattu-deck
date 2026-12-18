import { describe, expect, it, vi } from 'vitest';
import { RemoteRowModel } from '../src/remote-row-model.js';
import { serializeRemoteQueryParams } from '../src/remote-view.js';
import type { TableCoordinatorHooks, TableRuntime } from '../src/table-runtime.js';
import { getTableRemoteQueryParams, recomputeTableRows } from '../src/table-view-coordinator.js';
import type { TableColumn, TableRemoteBlockRequest, TableRemoteBlockResult } from '../src/types.js';

describe('T5.4: Preserve remote work on presentation changes', () => {
  it('produces canonical signatures across key ordering while sensitivity-checking query and measure changes', () => {
    const base = serializeRemoteQueryParams({
      sorts: [{ key: 'revenue', direction: 'desc' }],
      searchQuery: 'north',
      columnFilters: {
        region: { type: 'text', operator: 'eq', value: 'North' },
        tier: { type: 'set', values: ['A', 'B'] },
      },
      filterExpression: { join: 'and', conditions: [{ field: 'revenue', operator: 'gt', value: 10 }] },
      groupKeys: ['region'],
      measures: [
        { field: 'revenue', aggFunc: 'sum' },
        { field: 'units', aggFunc: 'avg' },
      ],
    });

    // Different key / measure order represents the exact same remote query
    const reordered = serializeRemoteQueryParams({
      sorts: [{ direction: 'desc', key: 'revenue' }],
      searchQuery: 'north',
      columnFilters: {
        tier: { values: ['A', 'B'], type: 'set' },
        region: { value: 'North', operator: 'eq', type: 'text' },
      },
      filterExpression: { conditions: [{ value: 10, operator: 'gt', field: 'revenue' }], join: 'and' },
      groupKeys: ['region'],
      measures: [
        { field: 'units', aggFunc: 'avg' },
        { field: 'revenue', aggFunc: 'sum' },
      ],
    });
    expect(reordered).toBe(base);

    // Changing a requested measure (aggFunc) changes signature
    const changedMeasure = serializeRemoteQueryParams({
      sorts: [{ key: 'revenue', direction: 'desc' }],
      searchQuery: 'north',
      columnFilters: {
        region: { type: 'text', operator: 'eq', value: 'North' },
        tier: { type: 'set', values: ['A', 'B'] },
      },
      filterExpression: { join: 'and', conditions: [{ field: 'revenue', operator: 'gt', value: 10 }] },
      groupKeys: ['region'],
      measures: [
        { field: 'revenue', aggFunc: 'max' },
        { field: 'units', aggFunc: 'avg' },
      ],
    });
    expect(changedMeasure).not.toBe(base);
  });

  it('retains remote cache, expanded groups, and in-flight requests on presentation changes, and aborts on real query changes', async () => {
    const columns: TableColumn[] = [
      { key: 'id', label: 'ID', width: 80 },
      { key: 'region', label: 'Region', width: 120 },
      { key: 'revenue', label: 'Revenue', width: 120, aggFunc: 'sum' },
    ];

    const requests: Array<{
      req: TableRemoteBlockRequest;
      resolve: (val: TableRemoteBlockResult) => void;
    }> = [];

    const model = new RemoteRowModel(
      {
        blockSize: 20,
        getRows: (req) =>
          new Promise<TableRemoteBlockResult>((resolve) => {
            requests.push({ req, resolve });
          }),
      },
      () => {}
    );

    const rt = {
      options: { rows: [], columns, rowKey: 'id' },
      columns,
      baseColumns: columns,
      calculatedColumns: [],
      conditionalFormats: [],
      conditionalFormatCtx: null,
      columnOrder: ['id', 'region', 'revenue'],
      columnWidths: new Map(),
      computedFlexWidths: new Map(),
      columnMaxValues: new Map(),
      hiddenColumns: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map(),
      pinnedRowKeys: new Set<string>(),
      rowOrder: [] as string[],
      columnFilterValues: new Map(),
      selectedRowKeys: new Set<string>(),
      selectionMode: 'explicit',
      excludedRowKeys: new Set<string>(),
      lastSelectedRowKey: null,
      focusedRowKey: null,
      focusedDisplayIndex: -1,
      activeCell: null,
      rangeAnchor: null,
      cellRanges: [],
      sorts: [],
      searchQuery: '',
      filterExpression: null,
      groupBy: ['region'],
      processedRows: [],
      displayRows: [],
      collapsedGroups: new Set<string>(),
      expandedGroups: new Set<string>(),
      expandedRemoteGroups: new Set<string>(['region::North']),
      remoteExpandedGroupSpans: [],
      remoteExpandAllMaxDepth: 1,
      remoteCollapsedGroupOverrides: new Set<string>(),
      remoteModel: model,
      lastRemoteQuerySig: null,
      rowLayout: null,
      rowActionButtons: [],
      dom: {
        rootEl: { dir: 'ltr' },
        scrollerEl: { clientWidth: 600, scrollLeft: 0, scrollTop: 320, setAttribute: () => {} },
        headerWrapEl: { style: {} },
        groupHeaderEl: { style: {} },
        headerEl: { style: {} },
        filterRowEl: { style: {} },
        spacerEl: { style: {} },
        remoteBannerEl: { style: {}, innerHTML: '' },
      },
    } as unknown as TableRuntime;

    const invalidateSpy = vi.spyOn(model, 'invalidateAndReset');
    let syncRemoteCalls = 0;
    const hooks = {
      syncRemoteView: () => {
        syncRemoteCalls += 1;
      },
      rebuildRowLayout: () => {},
      updateCountText: () => {},
      renderPagination: () => {},
      renderHeader: () => {},
      renderVisibleRows: () => {},
      renderTotalsRow: () => {},
    } as unknown as TableCoordinatorHooks;

    // 1. Initial load records signature and issues block 0 request
    const initialParams = getTableRemoteQueryParams(rt);
    rt.lastRemoteQuerySig = serializeRemoteQueryParams(initialParams);
    model.invalidateAndReset(initialParams);
    expect(requests).toHaveLength(1);
    const firstSignal = requests[0]!.req.signal!;
    expect(firstSignal.aborted).toBe(false);

    // Resolve initial root groups request
    requests[0]!.resolve({
      totalRows: 40,
      rows: [],
      groups: [{ groupKey: 'region::North', label: 'North', path: ['North'], childCount: 20 }],
    });
    await Promise.resolve();
    expect(model.getCachedBlockCount()).toBe(1);

    // 2. Presentation-only changes: hide column, change width, change label -> NO invalidation, NO new requests
    rt.hiddenColumns.add('region');
    columns[2]!.label = 'Total Revenue';
    recomputeTableRows(rt, hooks);
    expect(invalidateSpy).toHaveBeenCalledTimes(1); // Only initial call
    expect(requests).toHaveLength(1);
    expect(syncRemoteCalls).toBe(0);
    expect(rt.expandedRemoteGroups.has('region::North')).toBe(true);
    expect(rt.dom.scrollerEl.scrollTop).toBe(320);
    expect(model.getCachedBlockCount()).toBe(1);

    // 3. Changing sort while slow request is in-flight aborts prior slow request
    rt.sorts = [{ key: 'revenue', direction: 'desc' }];
    recomputeTableRows(rt, hooks);
    expect(requests).toHaveLength(2);
    const secondSignal = requests[1]!.req.signal!;
    expect(secondSignal.aborted).toBe(false);

    // Mutate query mid-flight (changing measure aggFunc) -> aborts secondSignal!
    columns[2]!.aggFunc = 'avg';
    recomputeTableRows(rt, hooks);
    expect(secondSignal.aborted).toBe(true);
    expect(requests).toHaveLength(3);

    // Presentation-only change mid-flight MUST NOT abort thirdSignal
    const thirdSignal = requests[2]!.req.signal!;
    rt.hiddenColumns.delete('region');
    recomputeTableRows(rt, hooks);
    expect(thirdSignal.aborted).toBe(false);
    expect(requests).toHaveLength(3);

    // Stale slow response resolving for aborted second request does not populate cache
    requests[1]!.resolve({ totalRows: 999, rows: [{ id: 'stale' }] });
    await Promise.resolve();
    expect(model.getTotalRows()).toBe(0);

    // Current third request resolves cleanly
    requests[2]!.resolve({
      totalRows: 10,
      rows: [],
      groups: [{ groupKey: 'region::South', label: 'South', path: ['South'], childCount: 10 }],
    });
    await Promise.resolve();
    expect(model.getTotalRows()).toBe(10);

    model.destroy();
  });
});
