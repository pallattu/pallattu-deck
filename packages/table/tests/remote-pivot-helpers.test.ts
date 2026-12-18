import { describe, expect, it, vi } from 'vitest';
import { createHttpRemotePivotSource } from '@pallattu/transport';
import {
  RemoteRowModel,
  buildRemotePivotRequest,
  createRemotePivotColumnDefs,
  createRemotePivotRowSource,
  normalizeRemotePivotResult,
  type TableColumn,
  type TableRemoteBlockRequest,
  type TableRemotePivotMetadata,
} from '../src/index.js';
import { buildRemoteQueryParams } from '../src/remote-view.js';

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 12));
}

describe('Remote pivot and grouping helpers', () => {
  it('buildRemotePivotRequest normalizes defaults and clones filters/arrays', () => {
    const req: TableRemoteBlockRequest = {
      startRow: 0,
      endRow: 25,
      sorts: [{ key: 'revenue', dir: 'desc' }],
      searchQuery: 'emea',
      columnFilters: { status: { type: 'set', values: ['Closed'] } },
      groupKeys: [],
    };

    const payload = buildRemotePivotRequest(req, {
      defaultGroupKeys: ['region', 'country'],
      defaultMeasures: [{ field: 'revenue', aggFunc: 'sum' }],
      defaultPivot: { pivotMode: true, pivotCols: ['quarter'] },
    });

    expect(payload.groupKeys).toEqual(['region', 'country']);
    expect(payload.groupPath).toEqual([]);
    expect(payload.measures).toEqual([{ field: 'revenue', aggFunc: 'sum' }]);
    expect(payload.pivot).toEqual({ pivotMode: true, pivotCols: ['quarter'] });
    expect(payload.sorts).not.toBe(req.sorts);
  });

  it('normalizeRemotePivotResult sanitizes malformed server responses and retains pivot metadata', () => {
    const normalized = normalizeRemotePivotResult({
      rows: [{ id: '1', revenue: 400 }, null, 'bad-row'],
      totalRows: 12.8,
      groups: [
        { path: ['EMEA', 'DE'], childCount: 4.9, aggregates: { revenue: 1200, broken: NaN } },
        'bad-group',
      ],
      aggregates: { revenue: 5000, ignored: Infinity },
      pivot: { pivotMode: true, pivotCols: ['quarter'], pivotValues: ['Q1', 'Q2'] },
    });

    expect(normalized.rows).toEqual([{ id: '1', revenue: 400 }]);
    expect(normalized.totalRows).toBe(12);
    expect(normalized.groups).toEqual([
      {
        groupKey: 'EMEA / DE',
        label: 'DE',
        path: ['EMEA', 'DE'],
        childCount: 4,
        aggregates: { revenue: 1200 },
      },
    ]);
    expect(normalized.aggregates).toEqual({ revenue: 5000 });
    expect(normalized.pivot).toEqual({
      pivotMode: true,
      pivotCols: ['quarter'],
      pivotValues: ['Q1', 'Q2'],
    });
  });

  it('createRemotePivotColumnDefs generates single-measure and grouped multi-measure pivot columns', () => {
    const base: TableColumn[] = [{ key: 'group', label: 'Group', width: 180 }];
    const single = createRemotePivotColumnDefs(
      base,
      { pivotMode: true, pivotCols: ['quarter'], pivotValues: ['Q1', 'Q2'] },
      [{ field: 'revenue', aggFunc: 'sum' }]
    );
    expect(single.map((c) => c.key)).toEqual(['group', 'Q1::revenue', 'Q2::revenue']);
    expect(single[1]?.group).toBeUndefined();

    const multi = createRemotePivotColumnDefs(
      base,
      { pivotMode: true, pivotCols: ['quarter'], pivotValues: ['Q1', 'Q2'] },
      [
        { field: 'revenue', aggFunc: 'sum' },
        { field: 'margin', aggFunc: 'avg' },
      ]
    );
    expect(multi.map((c) => ({ key: c.key, group: c.group }))).toEqual([
      { key: 'group', group: undefined },
      { key: 'Q1::revenue', group: ['Q1'] },
      { key: 'Q1::margin', group: ['Q1'] },
      { key: 'Q2::revenue', group: ['Q2'] },
      { key: 'Q2::margin', group: ['Q2'] },
    ]);
  });

  it('buildRemoteQueryParams forwards enabled pivotConfig groupKeys, measures, and pivot metadata', () => {
    const params = buildRemoteQueryParams({
      columnFilterValues: new Map(),
      groupBy: undefined,
      columns: [{ key: 'region', label: 'Region' }],
      sorts: [],
      searchQuery: '',
      filterExpression: null,
      pivotConfig: {
        enabled: true,
        rowFields: ['region', 'country'],
        columnFields: ['quarter'],
        values: [
          { field: 'revenue', aggFunc: 'sum' },
          { field: 'orders', aggFunc: 'count' },
        ],
      },
    });

    expect(params.groupKeys).toEqual(['region', 'country']);
    expect(params.measures).toEqual([
      { field: 'revenue', aggFunc: 'sum' },
      { field: 'orders', aggFunc: 'count' },
    ]);
    expect(params.pivot).toEqual({
      pivotMode: true,
      pivotCols: ['quarter'],
    });
  });

  it('works cleanly with @pallattu/transport createHttpRemotePivotSource and RemoteRowModel across nested expansion, filter invalidation, stale responses, and failed-request recovery', async () => {
    const pivotChanges: TableRemotePivotMetadata[] = [];
    let failDeOnce = true;
    let delayAmericasMs = 0;

    const mockFetch: typeof fetch = vi.fn(async (_input, init) => {
      const payload = JSON.parse(String(init?.body ?? '{}')) as {
        searchQuery?: string;
        groupPath?: string[];
        startRow?: number;
        endRow?: number;
      };
      const path = payload.groupPath ?? [];

      if (path.length === 1 && path[0] === 'AMER' && delayAmericasMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayAmericasMs));
      }

      let body: unknown;
      if (payload.searchQuery === 'apac') {
        body = {
          totalRows: 1,
          rows: [],
          groups: [
            {
              groupKey: 'APAC',
              label: 'APAC',
              path: ['APAC'],
              childCount: 1,
              aggregates: { 'Q1::revenue': 900, 'Q2::revenue': 1100 },
            },
          ],
          pivot: { pivotMode: true, pivotCols: ['quarter'], pivotValues: ['Q1', 'Q2'] },
        };
      } else if (path.length === 0) {
        body = {
          totalRows: 6,
          rows: [],
          groups: [
            {
              groupKey: 'EMEA',
              label: 'EMEA',
              path: ['EMEA'],
              childCount: 2,
              aggregates: { 'Q1::revenue': 3000, 'Q2::revenue': 4000 },
            },
            {
              groupKey: 'AMER',
              label: 'AMER',
              path: ['AMER'],
              childCount: 1,
              aggregates: { 'Q1::revenue': 2000, 'Q2::revenue': 2500 },
            },
          ],
          aggregates: { 'Q1::revenue': 5000, 'Q2::revenue': 6500 },
          pivot: { pivotMode: true, pivotCols: ['quarter'], pivotValues: ['Q1', 'Q2'] },
        };
      } else if (path.length === 1 && path[0] === 'EMEA') {
        body = {
          totalRows: 2,
          rows: [],
          groups: [
            {
              groupKey: 'EMEA/DE',
              label: 'DE',
              path: ['EMEA', 'DE'],
              childCount: 2,
              aggregates: { 'Q1::revenue': 1800, 'Q2::revenue': 2400 },
            },
            {
              groupKey: 'EMEA/FR',
              label: 'FR',
              path: ['EMEA', 'FR'],
              childCount: 1,
              aggregates: { 'Q1::revenue': 1200, 'Q2::revenue': 1600 },
            },
          ],
        };
      } else if (path.length === 1 && path[0] === 'AMER') {
        body = {
          totalRows: 1,
          rows: [{ id: 'AMER-US-1', region: 'AMER', country: 'US', 'Q1::revenue': 2000 }],
        };
      } else if (path.length === 2 && path[0] === 'EMEA' && path[1] === 'DE') {
        if (failDeOnce) {
          failDeOnce = false;
          return new Response(JSON.stringify({ message: 'DE cube unavailable' }), {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'Content-Type': 'application/json' },
          });
        }
        body = {
          totalRows: 2,
          rows: [
            { id: 'DE-1', region: 'EMEA', country: 'DE', account: 'Berlin', 'Q1::revenue': 1000, 'Q2::revenue': 1400 },
            { id: 'DE-2', region: 'EMEA', country: 'DE', account: 'Munich', 'Q1::revenue': 800, 'Q2::revenue': 1000 },
          ],
        };
      } else if (path.length === 2 && path[0] === 'EMEA' && path[1] === 'FR') {
        body = {
          totalRows: 1,
          rows: [
            { id: 'FR-1', region: 'EMEA', country: 'FR', account: 'Paris', 'Q1::revenue': 1200, 'Q2::revenue': 1600 },
          ],
        };
      } else {
        body = { totalRows: 0, rows: [] };
      }

      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const transport = createHttpRemotePivotSource({
      url: '/api/remote-pivot',
      fetch: mockFetch,
      blockSize: 10,
      defaultPivot: { pivotMode: true, pivotCols: ['quarter'] },
    });

    const source = createRemotePivotRowSource({
      transport,
      onPivotMetadataChange: (pivot) => {
        pivotChanges.push(pivot);
      },
    });

    const model = new RemoteRowModel(source, () => {});
    const baseParams = {
      sorts: [],
      searchQuery: '',
      columnFilters: {},
      groupKeys: ['region', 'country'],
      measures: [{ field: 'revenue', aggFunc: 'sum' as const }],
      pivot: { pivotMode: true, pivotCols: ['quarter'] },
    };

    // 1. Load root groups and pivot metadata
    model.invalidateAndReset(baseParams);
    await flushMicrotasks();

    expect(model.getRootGroups().map((g) => g.groupKey)).toEqual(['EMEA', 'AMER']);
    expect(model.getPivotMetadata()?.pivotValues).toEqual(['Q1', 'Q2']);
    expect(pivotChanges).toHaveLength(1);

    // 2. Expand nested EMEA -> FR succeeds, DE fails once, then retryFailed recovers DE
    model.ensureGroupChildren(['EMEA'], baseParams, 0, 9);
    await flushMicrotasks();
    expect(model.isGroupSubgrouped(['EMEA'])).toBe(true);
    expect(model.getGroupSubgroupAt(['EMEA'], 0)?.groupKey).toBe('EMEA/DE');

    model.ensureGroupChildren(['EMEA', 'FR'], baseParams, 0, 9);
    model.ensureGroupChildren(['EMEA', 'DE'], baseParams, 0, 9);
    await flushMicrotasks();

    expect(model.getGroupChildRowAt(['EMEA', 'FR'], 0)?.id).toBe('FR-1');
    expect(model.getGroupChildRowAt(['EMEA', 'DE'], 0)).toBeNull();
    expect(model.getLastError()).toBeTruthy();

    model.retryFailed(baseParams);
    await flushMicrotasks();

    expect(model.getLastError()).toBeNull();
    expect(model.getGroupChildRowAt(['EMEA', 'DE'], 0)?.id).toBe('DE-1');
    expect(model.getGroupChildRowAt(['EMEA', 'DE'], 1)?.id).toBe('DE-2');

    // 3. Stale response handling when filter changes before an in-flight AMER child request resolves
    delayAmericasMs = 45;
    model.ensureGroupChildren(['AMER'], baseParams, 0, 9);
    model.invalidateAndReset({ ...baseParams, searchQuery: 'apac' });
    await new Promise((resolve) => setTimeout(resolve, 65));

    expect(model.getRootGroups().map((g) => g.groupKey)).toEqual(['APAC']);
    expect(model.hasLoadedGroupChildren(['AMER'])).toBe(false);
    expect(model.getGroupChildRowAt(['AMER'], 0)).toBeNull();

    model.destroy();
  });
});
