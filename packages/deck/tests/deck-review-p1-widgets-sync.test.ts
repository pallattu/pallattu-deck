import { describe, expect, it, vi } from 'vitest';
import {
  Deck,
  DeckStore,
  createDefaultConfig,
  createDeckStateSync,
  createMemoryDeckSyncHub,
  previewDeckPatch,
  serializeDeckConfig,
  type DeckStateSyncEnvelope,
  type FilterRule,
} from '../src/index.js';
import { seedBookmarkWidgetStates } from '../src/core/deck-state-helpers.js';

describe('Deck review P1: widget updates, validation, sync, and capabilities (DK32-DK39)', () => {
  it('DK34: rejects invalid widget add/update before mutating config, history, selection, callbacks, or save status', () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk34',
        widgets: [
          {
            id: 'w1',
            type: 'kpi',
            title: 'Revenue',
            position: { x: 0, y: 0, w: 4, h: 2 },
          },
        ],
      }),
      mode: 'edit',
    });

    deck.selectWidget('w1');
    const onWidgetAdd = vi.fn();
    const onWidgetUpdate = vi.fn();
    const onChange = vi.fn();
    deck.on('widgetAdd', onWidgetAdd);
    deck.on('widgetUpdate', onWidgetUpdate);
    deck.on('change', onChange);

    expect(deck.getSaveStatus().status).toBe('clean');
    const beforeCanUndo = deck.canUndo;
    const beforeCanRedo = deck.canRedo;

    expect(() =>
      deck.updateWidget('w1', { position: { x: 0, y: 0, w: -1, h: 2 } })
    ).toThrow(/Invalid widget update/);

    expect(() =>
      deck.addWidget({
        id: 'w-bad',
        type: 'kpi',
        title: 'Bad Widget',
        position: { x: 0, y: 0, w: 0, h: 2 },
      })
    ).toThrow(/Invalid widget/);

    expect(() =>
      deck.updateWidget('w1', { position: null as unknown as { x: number; y: number; w: number; h: number } })
    ).toThrow(/Invalid widget update/);

    expect(deck.exportConfig().widgets).toHaveLength(1);
    expect(deck.exportConfig().widgets[0]?.position.w).toBe(4);
    expect(deck.getSelectedWidgetId()).toBe('w1');
    expect(deck.canUndo).toBe(beforeCanUndo);
    expect(deck.canRedo).toBe(beforeCanRedo);
    expect(onWidgetAdd).not.toHaveBeenCalled();
    expect(onWidgetUpdate).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    expect(deck.getSaveStatus().status).toBe('clean');
    expect(() => serializeDeckConfig(deck.exportConfig())).not.toThrow();

    // Direct DeckStore usage also validates before mutating.
    const store = new DeckStore(
      createDefaultConfig({
        id: 'dk34-store',
        widgets: [
          {
            id: 's1',
            type: 'kpi',
            title: 'Store KPI',
            position: { x: 0, y: 0, w: 4, h: 2 },
          },
        ],
      }),
      'edit'
    );
    const listener = vi.fn();
    store.subscribe(listener);
    expect(() =>
      store.updateWidget('s1', { position: { x: 0, y: 0, w: -3, h: 2 } })
    ).toThrow(/Invalid widget update/);
    expect(() =>
      store.addWidget({
        id: 's-bad',
        type: 'kpi',
        title: 'Bad Store Widget',
        position: { x: 0, y: 0, w: 0, h: 2 },
      })
    ).toThrow(/Invalid widget/);
    expect(listener).not.toHaveBeenCalled();
    expect(store.canUndo).toBe(false);
    expect(store.getConfig().widgets).toHaveLength(1);

    deck.destroy();
  });

  it('DK35: rejects widget id changes in updateWidget patches and preserves widget and actions', () => {
    const config = createDefaultConfig({
      id: 'dk35',
      widgets: [
        {
          id: 'orders-chart',
          type: 'chart',
          title: 'Orders',
          position: { x: 0, y: 0, w: 6, h: 4 },
        },
      ],
      actions: [
        {
          id: 'act-1',
          sourceWidgetId: 'orders-chart',
          trigger: 'select',
          kind: 'filter',
          parameterMappings: [{ sourceField: 'region', targetField: 'region' }],
        },
      ],
    });

    const result = previewDeckPatch(config, {
      version: 1,
      operations: [
        {
          op: 'updateWidget',
          widgetId: 'orders-chart',
          patch: { id: 'renamed-chart', title: 'Renamed' },
        },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.nextConfig).toBeNull();
    expect(result.errors.some((e) => e.includes('patch.operations[0].patch.id'))).toBe(true);

    // Original config and action remain intact.
    expect(config.widgets[0]?.id).toBe('orders-chart');
    expect(config.actions?.[0]?.sourceWidgetId).toBe('orders-chart');

    const deck = new Deck({ config });
    const applied = deck.applyPatch({
      version: 1,
      operations: [
        {
          op: 'updateWidget',
          widgetId: 'orders-chart',
          patch: { id: 'renamed-chart', title: 'Renamed' },
        },
      ],
    });
    expect(applied.valid).toBe(false);
    expect(deck.exportConfig().widgets[0]?.id).toBe('orders-chart');
    expect(deck.exportConfig().actions?.[0]?.sourceWidgetId).toBe('orders-chart');
    deck.destroy();
  });

  it('DK36: tracks per-origin sequence numbers and discards out-of-order, duplicate, and malformed sync envelopes', () => {
    const hub = createMemoryDeckSyncHub();
    const deck = new Deck({ config: createDefaultConfig({ id: 'dk36' }) });
    const appliedSeqs: string[] = [];

    const sync = createDeckStateSync(deck, {
      transport: hub,
      originId: 'receiver',
      scopes: ['filters'],
      onSyncApplied: (env) => appliedSeqs.push(`${env.originId}:${env.seq}`),
    });

    const makeFilter = (val: string): FilterRule[] => [
      { id: 'f-region', field: 'region', operator: 'eq', value: val },
    ];

    // Send seq 2 from peer-a first -> accepted
    hub.publish({
      kind: 'pallattu-deck-state',
      version: 1,
      originId: 'peer-a',
      seq: 2,
      timestamp: Date.now(),
      state: { filters: makeFilter('North') },
    });
    expect(deck.exportConfig().filters[0]?.value).toBe('North');

    // Delayed seq 1 from peer-a -> ignored
    hub.publish({
      kind: 'pallattu-deck-state',
      version: 1,
      originId: 'peer-a',
      seq: 1,
      timestamp: Date.now(),
      state: { filters: makeFilter('Stale') },
    });
    expect(deck.exportConfig().filters[0]?.value).toBe('North');

    // Duplicate seq 2 from peer-a -> ignored
    hub.publish({
      kind: 'pallattu-deck-state',
      version: 1,
      originId: 'peer-a',
      seq: 2,
      timestamp: Date.now(),
      state: { filters: makeFilter('Dup') },
    });
    expect(deck.exportConfig().filters[0]?.value).toBe('North');

    // Independent sender peer-b with seq 1 -> accepted
    hub.publish({
      kind: 'pallattu-deck-state',
      version: 1,
      originId: 'peer-b',
      seq: 1,
      timestamp: Date.now(),
      state: { filters: makeFilter('West') },
    });
    expect(deck.exportConfig().filters[0]?.value).toBe('West');

    // Malformed envelopes -> safely ignored
    const badEnvelopes: unknown[] = [
      null,
      'not-an-object',
      [],
      { kind: 'wrong', version: 1, originId: 'peer-c', seq: 1, state: { filters: makeFilter('Bad1') } },
      { kind: 'pallattu-deck-state', version: 2, originId: 'peer-c', seq: 1, state: { filters: makeFilter('Bad2') } },
      { kind: 'pallattu-deck-state', version: 1, originId: '', seq: 1, state: { filters: makeFilter('Bad3') } },
      { kind: 'pallattu-deck-state', version: 1, originId: 'peer-c', seq: 0, state: { filters: makeFilter('Bad4') } },
      { kind: 'pallattu-deck-state', version: 1, originId: 'peer-c', seq: Number.NaN, state: { filters: makeFilter('Bad5') } },
      { kind: 'pallattu-deck-state', version: 1, originId: 'peer-c', seq: 1.5, state: { filters: makeFilter('Bad6') } },
      { kind: 'pallattu-deck-state', version: 1, originId: 'peer-c', seq: 1, state: null },
    ];
    for (const bad of badEnvelopes) {
      hub.publish(bad as DeckStateSyncEnvelope);
    }
    expect(deck.exportConfig().filters[0]?.value).toBe('West');
    expect(appliedSeqs).toEqual(['peer-a:2', 'peer-b:1']);

    // Newer seq 3 from peer-a -> accepted
    hub.publish({
      kind: 'pallattu-deck-state',
      version: 1,
      originId: 'peer-a',
      seq: 3,
      timestamp: Date.now(),
      state: { filters: makeFilter('South') },
    });
    expect(deck.exportConfig().filters[0]?.value).toBe('South');

    sync.destroy();
    hub.destroy?.();
    deck.destroy();
  });

  it('DK37: seedBookmarkWidgetStates honors includeWidgetStates scope and clears stale state', () => {
    const map = new Map<string, Record<string, unknown>>([['old', { count: 1 }]]);
    const cfg = createDefaultConfig({
      id: 'dk37-seed',
      activeBookmarkId: 'bm-1',
      bookmarks: [
        {
          id: 'bm-1',
          name: 'Saved View',
          filters: [],
          widgetStates: { w1: { count: 99 } },
        },
      ],
    });
    seedBookmarkWidgetStates(cfg, map);
    expect(map.has('old')).toBe(false);
    expect(map.get('w1')).toEqual({ count: 99 });

    const excludedCfg = createDefaultConfig({
      id: 'dk37-excluded',
      activeBookmarkId: 'bm-2',
      bookmarks: [
        {
          id: 'bm-2',
          name: 'No Widget State',
          filters: [],
          scope: { includeWidgetStates: false },
          widgetStates: { w1: { count: 42 } },
        },
      ],
    });
    seedBookmarkWidgetStates(excludedCfg, map);
    expect(map.size).toBe(0);
  });

  it('DK38: keeps mode locked to view when allowEdit is false while host APIs still mutate config', () => {
    const modeEvents: string[] = [];
    const deck = new Deck({
      config: createDefaultConfig({ id: 'dk38' }),
      mode: 'edit',
      capabilities: { allowEdit: false },
    });
    deck.on('modeChange', ({ mode }) => modeEvents.push(mode));

    expect(deck.getMode()).toBe('view');
    deck.setMode('edit');
    expect(deck.getMode()).toBe('view');
    expect(modeEvents).toEqual([]);

    // Host mutation APIs remain available independently of UI edit capability.
    const added = deck.addWidget({
      id: 'host-added',
      type: 'kpi',
      title: 'Host KPI',
      position: { x: 0, y: 0, w: 4, h: 2 },
    });
    expect(added.id).toBe('host-added');
    deck.updateWidget('host-added', { title: 'Updated Host KPI' });
    expect(deck.exportConfig().widgets[0]?.title).toBe('Updated Host KPI');
    expect(deck.removeWidget('host-added')).toBe(true);
    expect(deck.exportConfig().widgets).toHaveLength(0);

    deck.destroy();
  });
});
