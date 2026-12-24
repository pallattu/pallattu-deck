import { describe, expect, it, vi } from 'vitest';
import {
  Deck,
  createDefaultConfig,
  createDeckStateSync,
  createMemoryDeckSyncHub,
  exportDeckToXlsx,
  parseDeckConfig,
  serializeDeckConfig,
  type DeckStateSyncEnvelope,
  type FilterRule,
} from '../src/index.js';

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

describe('Deck review P2: embedding, events, sync, comments, and xlsx summary (DK50, DK55-DK61)', () => {
  it('DK50: preserves dir, locale, and messages through createDefaultConfig/JSON and honors host override precedence', () => {
    const cfg = createDefaultConfig({
      id: 'dk50',
      dir: 'rtl',
      locale: 'ar-SA',
      messages: { editDashboard: 'تعديل اللوحة', save: 'حفظ' },
    });
    expect(cfg.dir).toBe('rtl');
    expect(cfg.locale).toBe('ar-SA');
    expect(cfg.messages).toEqual({ editDashboard: 'تعديل اللوحة', save: 'حفظ' });

    const roundTripped = parseDeckConfig(serializeDeckConfig(cfg));
    expect(roundTripped.dir).toBe('rtl');
    expect(roundTripped.locale).toBe('ar-SA');
    expect(roundTripped.messages).toEqual({ editDashboard: 'تعديل اللوحة', save: 'حفظ' });

    const fromConfig = new Deck({ config: roundTripped });
    expect(fromConfig.getDir()).toBe('rtl');
    expect(fromConfig.getLocale()).toBe('ar-SA');
    expect(fromConfig.getMessages().editDashboard).toBe('تعديل اللوحة');
    fromConfig.destroy();

    const withHostOverrides = new Deck({
      config: roundTripped,
      dir: 'ltr',
      locale: 'en-US',
      messages: { save: 'Save Override' },
    });
    expect(withHostOverrides.getDir()).toBe('ltr');
    expect(withHostOverrides.getLocale()).toBe('en-US');
    expect(withHostOverrides.getMessages()).toEqual({
      editDashboard: 'تعديل اللوحة',
      save: 'Save Override',
    });
    withHostOverrides.destroy();
  });

  it('DK55: isolates TTL-cached queryAsync rows and schema from caller mutations', async () => {
    const queryFn = vi.fn(async () => ({
      rows: [{ region: 'North', amount: 1 }],
      totalRows: 1,
      schema: [{ name: 'amount', type: 'number' as const, label: 'Amount' }],
    }));

    const deck = new Deck({
      config: createDefaultConfig({ id: 'dk55' }),
      asyncSources: [{ id: 'remote', cacheTtlMs: 60_000, query: queryFn }],
    });

    const first = await deck.queryAsync({ datasetId: 'remote' }, 'w1');
    expect(first.rows[0]?.amount).toBe(1);
    first.rows[0]!.amount = 22;
    first.schema[0]!.label = 'Tampered';

    const second = await deck.queryAsync({ datasetId: 'remote' }, 'w2');
    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(second.rows[0]?.amount).toBe(1);
    expect(second.schema[0]?.label).toBe('Amount');

    deck.destroy();
  });

  it('DK56: emits filterChange and widgetSelect once on loadConfig, patch clearFilters, and selected widget removal', () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk56-a',
        widgets: [{ id: 'w1', type: 'kpi', title: 'K1', position: { x: 0, y: 0, w: 4, h: 2 } }],
      }),
      mode: 'edit',
    });

    const filterEvents: FilterRule[][] = [];
    const selectEvents: Array<string | null> = [];
    deck.on('filterChange', ({ filters }) => filterEvents.push(filters));
    deck.on('widgetSelect', ({ widgetId }) => selectEvents.push(widgetId));

    deck.selectWidget('w1');
    selectEvents.length = 0;

    // loadConfig introduces filters and clears selection -> one event each
    deck.loadConfig(
      createDefaultConfig({
        id: 'dk56-b',
        widgets: [{ id: 'w2', type: 'kpi', title: 'K2', position: { x: 0, y: 0, w: 4, h: 2 } }],
        filters: [{ id: 'f1', field: 'region', operator: 'eq', value: 'North' }],
      })
    );
    expect(filterEvents).toHaveLength(1);
    expect(filterEvents[0]?.[0]?.value).toBe('North');
    expect(selectEvents).toEqual([null]);

    // patch clearFilters -> one filterChange
    filterEvents.length = 0;
    const patchRes = deck.applyPatch({
      version: 1,
      operations: [{ op: 'clearFilters' }],
    });
    expect(patchRes.valid).toBe(true);
    expect(filterEvents).toHaveLength(1);
    expect(filterEvents[0]).toEqual([]);

    // removing selected widget -> one widgetSelect(null)
    deck.selectWidget('w2');
    selectEvents.length = 0;
    expect(deck.removeWidget('w2')).toBe(true);
    expect(selectEvents).toEqual([null]);

    // scoped sync peer receives final filters with zero echo
    const hub = createMemoryDeckSyncHub();
    const peer = new Deck({ config: createDefaultConfig({ id: 'dk56-peer' }) });
    const published: DeckStateSyncEnvelope[] = [];
    const origPublish = hub.publish.bind(hub);
    hub.publish = (env) => {
      published.push(env);
      origPublish(env);
    };
    const syncA = createDeckStateSync(deck, { transport: hub, originId: 'a', scopes: ['filters'] });
    const syncB = createDeckStateSync(peer, { transport: hub, originId: 'b', scopes: ['filters'] });
    deck.setFilters([{ id: 'f-sync', field: 'region', operator: 'eq', value: 'West' }]);
    expect(peer.exportConfig().filters[0]?.value).toBe('West');
    expect(published).toHaveLength(1);

    syncA.destroy();
    syncB.destroy();
    hub.destroy?.();
    peer.destroy();
    deck.destroy();
  });

  it('DK57: syncs selection alongside config without redundant history entries and rejects invalid config', () => {
    const hub = createMemoryDeckSyncHub();
    const baseCfg = () =>
      createDefaultConfig({
        id: 'dk57',
        widgets: [{ id: 'w1', type: 'kpi', title: 'K1', position: { x: 0, y: 0, w: 4, h: 2 } }],
      });
    const deckA = new Deck({ config: baseCfg(), mode: 'edit' });
    const deckB = new Deck({ config: baseCfg(), mode: 'edit' });
    const syncA = createDeckStateSync(deckA, {
      transport: hub,
      originId: 'a',
      scopes: ['config', 'selection'],
    });
    const syncB = createDeckStateSync(deckB, {
      transport: hub,
      originId: 'b',
      scopes: ['config', 'selection'],
    });

    // Selection-only update reaches peer without adding an undo history step.
    deckA.selectWidget('w1');
    expect(deckB.getSelectedWidgetId()).toBe('w1');
    expect(deckB.undo()).toBe(false);

    // Clearing selection also propagates.
    deckA.selectWidget(null);
    expect(deckB.getSelectedWidgetId()).toBeNull();
    expect(deckB.undo()).toBe(false);

    // Invalid config envelope is rejected before applying selection.
    hub.publish({
      kind: 'pallattu-deck-state',
      version: 1,
      originId: 'attacker',
      seq: 1,
      timestamp: Date.now(),
      state: {
        config: { version: 99, id: 'bad', title: 'Bad', layout: { columns: 12, rowHeight: 72, gap: 12 }, widgets: [], filters: [] } as never,
        selectedWidgetId: 'w1',
      },
    });
    expect(deckB.getSelectedWidgetId()).toBeNull();
    expect(deckB.exportConfig().id).toBe('dk57');

    syncA.destroy();
    syncB.destroy();
    hub.destroy?.();
    deckA.destroy();
    deckB.destroy();
  });

  it('DK58: propagates explicit activeBookmarkId: null without deleting bookmarks or altering filters', () => {
    const hub = createMemoryDeckSyncHub();
    const cfg = createDefaultConfig({
      id: 'dk58',
      filters: [{ id: 'keep', field: 'region', operator: 'eq', value: 'East' }],
      bookmarks: [{ id: 'bm1', name: 'View 1', filters: [] }],
      activeBookmarkId: 'bm1',
    });
    const deck = new Deck({ config: cfg });
    const sync = createDeckStateSync(deck, {
      transport: hub,
      originId: 'peer-target',
      scopes: ['bookmarks'],
    });

    // Omitted activeBookmarkId preserves current active bookmark.
    hub.publish({
      kind: 'pallattu-deck-state',
      version: 1,
      originId: 'peer-src',
      seq: 1,
      timestamp: Date.now(),
      state: {},
    });
    expect(deck.getActiveBookmarkId()).toBe('bm1');

    // Explicit null clears activeBookmarkId while preserving bookmarks and filters.
    hub.publish({
      kind: 'pallattu-deck-state',
      version: 1,
      originId: 'peer-src',
      seq: 2,
      timestamp: Date.now(),
      state: { activeBookmarkId: null },
    });
    expect(deck.getActiveBookmarkId()).toBeNull();
    expect(deck.getBookmarks()).toHaveLength(1);
    expect(deck.exportConfig().filters[0]?.value).toBe('East');

    sync.destroy();
    hub.destroy?.();
    deck.destroy();
  });

  it('DK59: makes sync destroy terminal and idempotent across timers, resume, edits, and pushNow', async () => {
    const hub = createMemoryDeckSyncHub();
    const publishSpy = vi.fn();
    const origPublish = hub.publish.bind(hub);
    hub.publish = (env) => {
      publishSpy(env);
      origPublish(env);
    };
    const deck = new Deck({ config: createDefaultConfig({ id: 'dk59' }) });
    const sync = createDeckStateSync(deck, {
      transport: hub,
      originId: 'a',
      scopes: ['filters'],
      debounceMs: 25,
    });

    deck.setFilters([{ id: 'f1', field: 'region', operator: 'eq', value: 'North' }]);
    sync.destroy();
    sync.destroy();
    sync.resume();
    deck.setFilters([{ id: 'f2', field: 'region', operator: 'eq', value: 'South' }]);
    sync.pushNow();
    await new Promise((r) => setTimeout(r, 50));

    expect(publishSpy).not.toHaveBeenCalled();

    hub.destroy?.();
    deck.destroy();
  });

  it('DK60: rejects duplicate comment IDs on insertion and JSON import while allowing independent updates', () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk60',
        widgets: [{ id: 'w1', type: 'kpi', title: 'K1', position: { x: 0, y: 0, w: 4, h: 2 } }],
      }),
    });

    deck.addComment({ id: 'c1', widgetId: 'w1', author: 'Ana', text: 'First note' });
    expect(() =>
      deck.addComment({ id: 'c1', widgetId: 'w1', author: 'Bo', text: 'Duplicate note' })
    ).toThrow(/already exists/);
    expect(deck.getComments()).toHaveLength(1);

    deck.addComment({ id: 'c2', widgetId: 'w1', author: 'Bo', text: 'Second note' });
    expect(deck.resolveComment('c1', true)).toBe(true);
    expect(deck.getComments().find((c) => c.id === 'c1')?.resolved).toBe(true);
    expect(deck.getComments().find((c) => c.id === 'c2')?.resolved).toBeUndefined();
    expect(deck.removeComment('c2')).toBe(true);
    expect(deck.undo()).toBe(true);
    expect(deck.getComments()).toHaveLength(2);

    const badJson = JSON.stringify(
      createDefaultConfig({
        id: 'dk60-bad',
        comments: [
          { id: 'dup', widgetId: 'w1', author: 'A', text: 'One', createdAt: '2026-01-01T00:00:00.000Z' },
          { id: 'dup', widgetId: 'w1', author: 'B', text: 'Two', createdAt: '2026-01-01T00:00:00.000Z' },
        ],
      })
    );
    expect(() => parseDeckConfig(badJson)).toThrow(/comments\[1\]\.id.*duplicate/);

    deck.destroy();
  });

  it('DK61: counts only exported workbook widgets and reports accurate Scope labels', () => {
    const cfg = createDefaultConfig({
      id: 'dk61',
      title: 'Workbook Metrics',
      pages: [
        { id: 'p1', title: 'Overview' },
        { id: 'p2', title: 'Deep Dive' },
      ],
      widgets: [
        { id: 't1', type: 'table', title: 'Orders', pageId: 'p1', position: { x: 0, y: 0, w: 6, h: 4 } },
        { id: 'c1', type: 'chart', title: 'Trend', pageId: 'p1', position: { x: 6, y: 0, w: 6, h: 4 } },
        { id: 'k1', type: 'kpi', title: 'Revenue', pageId: 'p2', position: { x: 0, y: 0, w: 4, h: 2 }, options: { yField: 'v' } },
        { id: 'txt1', type: 'text', title: 'Notes', pageId: 'p1', position: { x: 0, y: 4, w: 12, h: 1 } },
      ],
    });
    const queryWidget = (w: { id: string }) =>
      w.id === 'k1' ? [{ v: 100 }] : [{ label: 'A', v: 1 }];

    // allPages with includeCharts: false -> exports t1 (table) + k1 (kpi on Summary) = 2; Scope value = "All pages"
    const noChartsXml = readZipEntries(
      exportDeckToXlsx({ config: cfg, activePageId: 'p1', queryWidget }, { scope: 'allPages', includeCharts: false })
    ).get('xl/worksheets/sheet1.xml') ?? '';
    expect(noChartsXml).toContain('All pages');
    expect(noChartsXml).not.toContain('>p1<');
    expect(noChartsXml).toContain('<v>2</v>');

    // activePage p1 with includeCharts: false -> exports only t1 = 1; Scope value = "Overview"
    const activeNoChartsXml = readZipEntries(
      exportDeckToXlsx({ config: cfg, activePageId: 'p1', queryWidget }, { scope: 'activePage', includeCharts: false })
    ).get('xl/worksheets/sheet1.xml') ?? '';
    expect(activeNoChartsXml).toContain('Overview');
    expect(activeNoChartsXml).toContain('<v>1</v>');

    // text-only config -> count 0
    const textOnlyCfg = createDefaultConfig({
      id: 'dk61-text',
      widgets: [{ id: 'txt', type: 'text', title: 'Only Text', position: { x: 0, y: 0, w: 6, h: 2 } }],
    });
    const textOnlyXml = readZipEntries(
      exportDeckToXlsx({ config: textOnlyCfg, queryWidget: () => [] })
    ).get('xl/worksheets/sheet1.xml') ?? '';
    expect(textOnlyXml).toContain('<v>0</v>');

    // empty config -> count 0
    const emptyXml = readZipEntries(
      exportDeckToXlsx({ config: createDefaultConfig({ id: 'dk61-empty' }), queryWidget: () => [] })
    ).get('xl/worksheets/sheet1.xml') ?? '';
    expect(emptyXml).toContain('<v>0</v>');
  });
});
