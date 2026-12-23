import { describe, expect, it, vi } from 'vitest';
import {
  Deck,
  createDefaultConfig,
  exportDeckToXlsx,
  type FilterRule,
} from '../src/index.js';
import { executeDeckAction } from '../src/core/action-executor.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function readZipEntries(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const entries = new Map<string, string>();
  let pos = 0;

  while (pos + 30 <= bytes.length) {
    const sig = view.getUint32(pos, true);
    if (sig !== 0x04034b50) break;
    const size = view.getUint32(pos + 22, true);
    const nameLen = view.getUint16(pos + 26, true);
    const extraLen = view.getUint16(pos + 28, true);
    const name = decoder.decode(bytes.subarray(pos + 30, pos + 30 + nameLen));
    const dataStart = pos + 30 + nameLen + extraLen;
    entries.set(name, decoder.decode(bytes.subarray(dataStart, dataStart + size)));
    pos = dataStart + size;
  }

  return entries;
}

describe('Deck review P1: data, actions, exports, and explain (DK19-DK31)', () => {
  it('DK19: reconciles persisted relationships across undo, loadConfig, and snapshots while preserving host relationships', () => {
    const hostRel = {
      id: 'host-rel',
      fromDataset: 'orders',
      fromField: 'cust_id',
      toDataset: 'customers',
      toField: 'id',
      cardinality: 'many-to-one' as const,
    };
    const cfgRel = {
      id: 'cfg-rel',
      fromDataset: 'orders',
      fromField: 'prod_id',
      toDataset: 'products',
      toField: 'id',
      cardinality: 'many-to-one' as const,
    };

    const deck = new Deck({
      config: createDefaultConfig({ id: 'dk19' }),
      datasets: [
        { id: 'orders', rows: [{ id: 1, cust_id: 'c1', prod_id: 'p1', amount: 100 }] },
        { id: 'customers', rows: [{ id: 'c1', tier: 'Enterprise' }] },
        { id: 'products', rows: [{ id: 'p1', category: 'Hardware' }] },
      ],
      relationships: [hostRel],
    });

    // Add config relationship -> registered in engine
    deck.addConfigRelationship(cfgRel);
    expect(deck.getRelationships().map((r) => r.id).sort()).toEqual(['cfg-rel', 'host-rel']);
    const joined = deck.query({ datasetId: 'orders', joinRelationshipIds: ['cfg-rel'] });
    expect(joined.rows[0]?.category).toBe('Hardware');

    // Undo removes cfg-rel from engine while preserving host-rel
    expect(deck.undo()).toBe(true);
    expect(deck.getRelationships().map((r) => r.id)).toEqual(['host-rel']);
    expect(() =>
      deck.query({ datasetId: 'orders', joinRelationshipIds: ['cfg-rel'] })
    ).toThrow(/not found/);

    // applyConfigSnapshot with cfg-rel registers it again
    deck.applyConfigSnapshot(createDefaultConfig({ id: 'dk19-snap', relationships: [cfgRel] }));
    expect(deck.getRelationships().map((r) => r.id).sort()).toEqual(['cfg-rel', 'host-rel']);

    // loadConfig with unrelated config removes cfg-rel but keeps host-rel
    deck.loadConfig(createDefaultConfig({ id: 'dk19-other' }));
    expect(deck.getRelationships().map((r) => r.id)).toEqual(['host-rel']);
    expect(
      deck.query({ datasetId: 'orders', joinRelationshipIds: ['host-rel'] }).rows[0]?.tier
    ).toBe('Enterprise');

    deck.destroy();
  });

  it('DK20: evicts cached rows on async source replacement, removal, and switch to local dataset', async () => {
    const deck = new Deck({ config: createDefaultConfig({ id: 'dk20' }) });

    deck.registerAsyncSource({
      id: 'metrics',
      cacheTtlMs: 60_000,
      query: async () => ({ rows: [{ n: 1 }], totalRows: 1, schema: [] }),
    });
    expect((await deck.queryAsync({ datasetId: 'metrics' })).rows[0]?.n).toBe(1);

    // Replace source -> cache evicted immediately
    deck.registerAsyncSource({
      id: 'metrics',
      cacheTtlMs: 60_000,
      query: async () => ({ rows: [{ n: 9 }], totalRows: 1, schema: [] }),
    });
    expect((await deck.queryAsync({ datasetId: 'metrics' })).rows[0]?.n).toBe(9);

    // Remove and re-add -> cache evicted
    expect(deck.removeDataset('metrics')).toBe(true);
    deck.registerAsyncSource({
      id: 'metrics',
      cacheTtlMs: 60_000,
      query: async () => ({ rows: [{ n: 12 }], totalRows: 1, schema: [] }),
    });
    expect((await deck.queryAsync({ datasetId: 'metrics' })).rows[0]?.n).toBe(12);

    // Transition to local dataset -> reads local rows
    deck.registerDataset({ id: 'metrics', rows: [{ n: 42 }] });
    expect(deck.isAsyncDataset('metrics')).toBe(false);
    expect(deck.query({ datasetId: 'metrics' }).rows[0]?.n).toBe(42);

    deck.destroy();
  });

  it('DK21: stops obsolete async responses from refilling cache or overwriting schema', async () => {
    const slowOld = deferred<{ rows: Array<{ n: number }>; totalRows: number; schema: Array<{ name: string; type: 'number'; role: 'measure'; label: string }> }>();
    const deck = new Deck({ config: createDefaultConfig({ id: 'dk21' }) });

    deck.registerAsyncSource({
      id: 'remote',
      cacheTtlMs: 60_000,
      query: async () => slowOld.promise,
    });

    const pOld = deck.queryAsync({ datasetId: 'remote' });
    deck.invalidateAsyncCache('remote');
    deck.registerAsyncSource({
      id: 'remote',
      cacheTtlMs: 60_000,
      query: async () => ({
        rows: [{ n: 9 }],
        totalRows: 1,
        schema: [{ name: 'n', type: 'number', role: 'measure', label: 'New N' }],
      }),
    });

    expect((await deck.queryAsync({ datasetId: 'remote' })).rows[0]?.n).toBe(9);

    // Complete obsolete request (ignoring AbortSignal)
    slowOld.resolve({
      rows: [{ n: 1 }],
      totalRows: 1,
      schema: [{ name: 'old', type: 'number', role: 'measure', label: 'Old Schema' }],
    });
    await pOld;

    expect((await deck.queryAsync({ datasetId: 'remote' })).rows[0]?.n).toBe(9);
    expect(deck.getDatasetSchemas().remote?.map((f) => f.name)).toEqual(['n']);

    deck.destroy();
  });

  it('DK22: enforces single replacement policy for local/remote ID collisions and clears both on removeDataset', async () => {
    const deck = new Deck({ config: createDefaultConfig({ id: 'dk22' }) });

    deck.registerDataset({ id: 'shared', rows: [{ v: 1 }] });
    expect(deck.isAsyncDataset('shared')).toBe(false);
    expect(deck.query({ datasetId: 'shared' }).rows[0]?.v).toBe(1);

    // Register remote over local -> local entry is replaced
    deck.registerAsyncSource({
      id: 'shared',
      query: async () => ({ rows: [{ v: 7 }], totalRows: 1, schema: [] }),
    });
    expect(deck.isAsyncDataset('shared')).toBe(true);
    expect(deck.getDataEngine().getDataset('shared')).toBeUndefined();
    expect((await deck.queryAsync({ datasetId: 'shared' })).rows[0]?.v).toBe(7);

    // Register local over remote -> remote adapter is replaced
    deck.registerDataset({ id: 'shared', rows: [{ v: 3 }] });
    expect(deck.isAsyncDataset('shared')).toBe(false);
    expect(deck.getDataEngine().hasAsyncSource('shared')).toBe(false);

    // Single removeDataset clears everything
    expect(deck.removeDataset('shared')).toBe(true);
    expect(deck.getDataset('shared')).toBeUndefined();
    expect(deck.isAsyncDataset('shared')).toBe(false);
    expect(deck.getDataEngine().getDataset('shared')).toBeUndefined();
    expect(deck.getDataEngine().hasAsyncSource('shared')).toBe(false);

    deck.destroy();
  });

  it('DK23: keys async distinct values by applicable filters and source generation, ignoring stale providers', async () => {
    const oldDistinct = deferred<string[]>();
    const newDistinct = deferred<string[]>();
    const onAsyncDistinctLoaded = vi.fn();
    const calls: Array<{ field: string; filters: FilterRule[] }> = [];

    const { DeckDataFacade } = await import('../src/core/deck-data-facade.js');
    const { DataEngine } = await import('@pallattu/data');
    let filters: FilterRule[] = [];

    const facade = new DeckDataFacade({
      dataEngine: new DataEngine(),
      getConfig: () => createDefaultConfig({ filters }),
      getParameterValues: () => ({}),
      isMounted: () => true,
      onAsyncDistinctLoaded,
    });

    facade.registerAsyncSource({
      id: 'geo',
      query: async () => ({ rows: [], totalRows: 0, schema: [] }),
      getDistinctValues: () => oldDistinct.promise,
    });
    expect(facade.getFilterBarDistinctValues('geo', 'city')).toEqual([]);

    // Replace provider before old request completes
    facade.registerAsyncSource({
      id: 'geo',
      query: async () => ({ rows: [], totalRows: 0, schema: [] }),
      getDistinctValues: (field, f) => {
        calls.push({ field, filters: f });
        if (calls.length === 1) return newDistinct.promise;
        return f.length > 0 ? ['Austin'] : ['Austin', 'Boston'];
      },
    });
    expect(facade.getFilterBarDistinctValues('geo', 'city')).toEqual([]);

    // Old provider resolves late -> ignored
    oldDistinct.resolve(['StaleOld']);
    await Promise.resolve();
    expect(onAsyncDistinctLoaded).not.toHaveBeenCalled();

    // New provider resolves -> accepted
    newDistinct.resolve(['Austin', 'Boston']);
    await Promise.resolve();
    await Promise.resolve();
    expect(onAsyncDistinctLoaded).toHaveBeenCalledTimes(1);
    expect(facade.getFilterBarDistinctValues('geo', 'city')).toEqual(['Austin', 'Boston']);

    // Parent filter changes -> triggers new request keyed by applicable filters
    filters = [{ id: 'p', field: 'state', operator: 'eq', value: 'TX' }];
    expect(facade.getFilterBarDistinctValues('geo', 'city')).toEqual([]);
    await Promise.resolve();
    await Promise.resolve();
    expect(facade.getFilterBarDistinctValues('geo', 'city')).toEqual(['Austin']);

    // Clearing parent filter returns full cached list
    filters = [];
    expect(facade.getFilterBarDistinctValues('geo', 'city')).toEqual(['Austin', 'Boston']);
  });

  it('DK24: honors global and widget scopes across datasets while isolating dataset scope', async () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk24',
        widgets: [
          { id: 'wx', type: 'table', title: 'X', datasetId: 'X', position: { x: 0, y: 0, w: 6, h: 2 } },
          { id: 'wy', type: 'table', title: 'Y', datasetId: 'Y', position: { x: 6, y: 0, w: 6, h: 2 } },
        ],
      }),
      datasets: [
        { id: 'X', rows: [{ n: 1 }, { n: 2 }] },
        { id: 'Y', rows: [{ n: 1 }, { n: 2 }] },
      ],
    });

    // Global drill from X applies to Y as well
    deck.drillDown('wx', 'n', 1, { scope: 'global' });
    expect(deck.query({ datasetId: 'Y' }, 'wy').rows).toEqual([{ n: 1 }]);

    // Widget-scoped drill from X targeting wy applies to Y for wy only
    deck.drillDown('wx', 'n', 2, { scope: 'widget', targetWidgetIds: ['wy'] });
    deck.setFilters(deck.exportConfig().filters.filter((f) => f.scope === 'widget'));
    expect(deck.query({ datasetId: 'Y' }, 'wy').rows).toEqual([{ n: 2 }]);
    expect(deck.query({ datasetId: 'Y' }, 'other').rows).toHaveLength(2);

    // Dataset-scoped drill on X stays isolated from Y
    deck.setFilters([]);
    deck.drillDown('wx', 'n', 1, { scope: 'dataset' });
    expect(deck.query({ datasetId: 'X' }, 'wx').rows).toEqual([{ n: 1 }]);
    expect(deck.query({ datasetId: 'Y' }, 'wy').rows).toHaveLength(2);

    // Remote query receives global scope rule originated from X
    const seenFilters: FilterRule[][] = [];
    deck.registerAsyncSource({
      id: 'R',
      query: async (_spec, globalFilters) => {
        seenFilters.push(globalFilters);
        return { rows: [], totalRows: 0, schema: [] };
      },
    });
    deck.setFilters([
      { id: 'g', field: 'n', operator: 'eq', value: 1, datasetId: 'X', scope: 'global' },
      { id: 'd', field: 'n', operator: 'eq', value: 2, datasetId: 'X', scope: 'dataset' },
    ]);
    await deck.queryAsync({ datasetId: 'R' }, 'wr');
    expect(seenFilters[0]?.map((f) => f.id)).toEqual(['g']);

    deck.destroy();
  });

  it('DK25: limits resetFilters action to its configured scope and preserves unaffected shared targets', () => {
    const initial: FilterRule[] = [
      { id: 'g1', field: 'year', operator: 'eq', value: 2026, scope: 'global' },
      { id: 'd1', field: 'org', operator: 'eq', value: 'A', scope: 'dataset', targetDatasetId: 'sales' },
      { id: 'w1-only', field: 'region', operator: 'eq', value: 'North', scope: 'widget', targetWidgetIds: ['w1'] },
      { id: 'shared', field: 'tier', operator: 'eq', value: 'Gold', scope: 'widget', targetWidgetIds: ['w1', 'w2'] },
    ];
    let current = initial;
    const baseDeps = {
      getConfig: () => createDefaultConfig({ filters: current }),
      getActivePageId: () => null,
      getNavigationStack: () => [],
      pushNavigationEntry: () => {},
      setFilters: (next: FilterRule[]) => { current = next; },
      setActivePageWithFilters: () => {},
      emitFilterChange: () => {},
      emitNavigationChange: () => {},
      emitChange: () => {},
      emitActionExecuted: () => {},
      announce: () => {},
    };

    executeDeckAction(
      {
        id: 'reset-w1',
        sourceWidgetId: 'w1',
        trigger: 'select',
        kind: 'resetFilters',
        filterScope: 'widget',
        targetWidgetIds: ['w1'],
      },
      'w1',
      { field: 'region', value: 'North' },
      baseDeps
    );
    expect(current.map((f) => f.id)).toEqual(['g1', 'd1', 'shared']);
    expect(current.find((f) => f.id === 'shared')?.targetWidgetIds).toEqual(['w2']);

    // Dataset reset clears only sales dataset filter
    executeDeckAction(
      {
        id: 'reset-sales',
        sourceWidgetId: 'w1',
        trigger: 'select',
        kind: 'resetFilters',
        filterScope: 'dataset',
        targetDatasetId: 'sales',
      },
      'w1',
      { field: 'org', value: 'A' },
      baseDeps
    );
    expect(current.map((f) => f.id)).toEqual(['g1', 'shared']);

    // Global reset clears remaining filters
    executeDeckAction(
      {
        id: 'reset-all',
        sourceWidgetId: 'w1',
        trigger: 'select',
        kind: 'resetFilters',
        filterScope: 'global',
      },
      'w1',
      { field: 'year', value: 2026 },
      baseDeps
    );
    expect(current).toEqual([]);
  });

  it('DK26: preserves anonymous (ID-less) filters during addFilter patches and replaces explicit matching IDs', () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk26',
        filters: [{ field: 'amount', operator: 'gte', value: 10 }],
      }),
    });

    const preview = deck.previewPatch({
      version: 1,
      operations: [
        { op: 'addFilter', filter: { field: 'amount', operator: 'lte', value: 50 } },
      ],
    });
    expect(preview.valid).toBe(true);
    expect(preview.nextConfig?.filters).toHaveLength(2);

    const applied = deck.applyPatch({
      version: 1,
      operations: [
        { op: 'addFilter', filter: { field: 'amount', operator: 'lte', value: 50 } },
      ],
    });
    expect(applied.applied).toBe(true);
    expect(deck.exportConfig().filters).toHaveLength(2);
    expect(deck.undo()).toBe(true);
    expect(deck.exportConfig().filters).toHaveLength(1);

    // Explicit matching ID still replaces
    deck.setFilters([{ id: 'f-a', field: 'region', operator: 'eq', value: 'East' }]);
    const replaceRes = deck.applyPatch({
      version: 1,
      operations: [
        { op: 'addFilter', filter: { id: 'f-a', field: 'region', operator: 'eq', value: 'West' } },
      ],
    });
    expect(replaceRes.applied).toBe(true);
    expect(deck.exportConfig().filters).toEqual([
      { id: 'f-a', field: 'region', operator: 'eq', value: 'West' },
    ]);

    deck.destroy();
  });

  it('DK27, DK28, DK29: exports filtered shorthand tables, handles remote worksheets explicitly, and infers late columns', async () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk27-29',
        title: 'Export Test',
        filters: [{ id: 'f1', field: 'keep', operator: 'eq', value: true }],
        widgets: [
          {
            id: 'tbl-short',
            type: 'table',
            title: 'Shorthand',
            datasetId: 'orders',
            position: { x: 0, y: 0, w: 6, h: 3 },
          },
          {
            id: 'tbl-explicit',
            type: 'table',
            title: 'Explicit',
            query: { datasetId: 'orders' },
            position: { x: 6, y: 0, w: 6, h: 3 },
          },
        ],
      }),
      datasets: [
        {
          id: 'orders',
          rows: [
            { name: 'Drop', keep: false },
            { name: 'Keep1', keep: true },
            { name: 'Keep2', keep: true, amount: 33333 },
          ],
        },
      ],
    });

    const entries = readZipEntries(deck.exportXlsx({ includeSummary: false }));
    const shortXml = entries.get('xl/worksheets/sheet1.xml') ?? '';
    const expXml = entries.get('xl/worksheets/sheet2.xml') ?? '';
    expect(shortXml).not.toContain('Drop');
    expect(shortXml).toContain('Keep1');
    expect(shortXml).toContain('33333');
    expect(shortXml).toContain('Amount');
    expect(expXml).not.toContain('Drop');
    expect(expXml).toContain('33333');

    // DK28: remote table throws synchronously by default, omits with note, and exports via exportXlsxAsync
    deck.addWidget({
      id: 'tbl-remote',
      type: 'table',
      title: 'Remote Data',
      query: { datasetId: 'remote_orders' },
    });
    deck.registerAsyncSource({
      id: 'remote_orders',
      query: async () => ({ rows: [{ v: 9 }], totalRows: 1, schema: [] }),
    });

    expect(() => deck.exportXlsx()).toThrow(/Cannot export remote widget/);

    const omitted: string[] = [];
    const omitEntries = readZipEntries(
      deck.exportXlsx({
        remoteWidgets: 'omit',
        onUnsupportedWidgets: (ws) => omitted.push(...ws.map((w) => w.widgetId)),
      })
    );
    expect(omitted).toEqual(['tbl-remote']);
    expect(omitEntries.get('xl/worksheets/sheet1.xml')).toContain('Omitted Remote Widget');

    const asyncRes = await deck.exportXlsxAsync();
    expect(asyncRes.exportedWidgetIds).toContain('tbl-remote');
    expect(readZipEntries(asyncRes.bytes).get('xl/worksheets/sheet4.xml')).toContain('9');

    // Partial result rejected unless allowPartial: true
    await expect(
      deck.exportXlsxAsync({
        resolveRemoteWidget: async () => ({ rows: [{ v: 9 }], totalRows: 100, partial: true }),
      })
    ).rejects.toThrow(/partial results/);

    const partialRes = await deck.exportXlsxAsync({
      allowPartial: true,
      resolveRemoteWidget: async () => ({ rows: [{ v: 9 }], totalRows: 100, partial: true }),
    });
    expect(partialRes.partialWidgets).toHaveLength(1);
    expect(readZipEntries(partialRes.bytes).get('xl/worksheets/sheet1.xml')).toContain(
      'Partial Remote Widget'
    );

    // Schema helper directly on exportDeckToXlsx
    const sparseBytes = exportDeckToXlsx({
      config: createDefaultConfig({
        widgets: [{ id: 't', type: 'table', title: 'Sparse', position: { x: 0, y: 0, w: 6, h: 2 } }],
      }),
      queryWidget: () => [{ a: 1 }, { a: 2, amount: 33333 }],
    });
    const sparseXml = readZipEntries(sparseBytes).get('xl/worksheets/sheet2.xml') ?? '';
    expect(sparseXml).toContain('amount');
    expect(sparseXml).toContain('33333');

    deck.destroy();
  });

  it('DK30: aborts and ignores late explain detail responses after loadConfig even with reused widget ID', async () => {
    const delayed = deferred<{ status: 'ready'; rows: Array<{ id: string }> }>();
    let capturedSignal: AbortSignal | undefined;

    const deck = new Deck({
      config: createDefaultConfig({
        id: 'report-a',
        widgets: [
          {
            id: 'kpi-1',
            type: 'kpi',
            title: 'Rev A',
            position: { x: 0, y: 0, w: 4, h: 2 },
            query: { datasetId: 'ds', aggregations: [{ field: 'n', op: 'sum', as: 'total' }] },
          },
        ],
      }),
      datasets: [{ id: 'ds', rows: [{ n: 10 }] }],
      enableExplain: true,
      onExplainDetail: (_ctx, signal) => {
        capturedSignal = signal;
        return delayed.promise;
      },
    });

    const exp = deck.explainWidgetMetric('kpi-1');
    expect(exp?.value).toBe(10);
    expect(capturedSignal?.aborted).toBe(false);

    // Load report B reusing widget ID kpi-1
    deck.loadConfig(
      createDefaultConfig({
        id: 'report-b',
        widgets: [
          {
            id: 'kpi-1',
            type: 'kpi',
            title: 'Rev B',
            position: { x: 0, y: 0, w: 4, h: 2 },
            query: { datasetId: 'ds', aggregations: [{ field: 'n', op: 'sum', as: 'total' }] },
          },
        ],
      })
    );
    expect(capturedSignal?.aborted).toBe(true);

    // Late resolution must not reopen or corrupt state
    delayed.resolve({ status: 'ready', rows: [{ id: 'stale-row-from-A' }] });
    await Promise.resolve();
    await Promise.resolve();

    deck.destroy();
  });

  it('DK31: supports Explain on remote metrics without throwing', async () => {
    const detailCalls: Array<{ datasetId: string; measureField: string }> = [];
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk31',
        widgets: [
          {
            id: 'remote-kpi',
            type: 'kpi',
            title: 'Remote KPI',
            position: { x: 0, y: 0, w: 4, h: 2 },
            query: { datasetId: 'r_ds', aggregations: [{ field: 'n', op: 'sum', as: 'total' }] },
            options: { yField: 'total' },
          },
        ],
      }),
      enableExplain: true,
      onExplainDetail: async (ctx) => {
        detailCalls.push({ datasetId: ctx.datasetId, measureField: ctx.measureField });
        return { status: 'ready', rows: [{ id: 'r1', n: 9 }] };
      },
    });
    deck.registerAsyncSource({
      id: 'r_ds',
      query: async () => ({ rows: [{ total: 9 }], totalRows: 1, schema: [] }),
    });

    const exp = deck.explainWidgetMetric('remote-kpi');
    expect(exp).not.toBeNull();
    expect(exp?.datasetId).toBe('r_ds');

    await new Promise((r) => setTimeout(r, 10));
    expect(detailCalls).toEqual([{ datasetId: 'r_ds', measureField: 'total' }]);

    deck.destroy();
  });
});
