import { describe, expect, it, vi } from 'vitest';
import {
  Deck,
  DeckStore,
  createDefaultConfig,
  diagnoseDeckConfig,
} from '../src/index.js';
import {
  buildFilterValueOptions,
  encodeFilterOptionKey,
} from '../src/ui/filter-bar.js';

describe('Deck review P2: keyboard access, filtering, selection, and overlap diagnostics (DK43-DK47)', () => {
  it('DK43: distinguishes typed filter option identities and disambiguates duplicate labels', () => {
    expect(encodeFilterOptionKey(1)).not.toBe(encodeFilterOptionKey('1'));
    expect(encodeFilterOptionKey(true)).not.toBe(encodeFilterOptionKey('true'));
    expect(encodeFilterOptionKey(-0)).not.toBe(encodeFilterOptionKey(0));

    const options = buildFilterValueOptions([1, '1', 1, 'North', true, 'true']);
    expect(options).toHaveLength(5);

    const numOne = options.find((o) => o.value === 1);
    const strOne = options.find((o) => o.value === '1');
    const north = options.find((o) => o.value === 'North');
    const boolTrue = options.find((o) => o.value === true);
    const strTrue = options.find((o) => o.value === 'true');

    expect(numOne?.label).toBe('1 (number)');
    expect(strOne?.label).toBe('1 (string)');
    expect(north?.label).toBe('North');
    expect(boolTrue?.label).toBe('true (boolean)');
    expect(strTrue?.label).toBe('true (string)');
  });

  it('DK44: suppresses only originating cross-filters rather than unrelated filters sharing a widget ID', () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk44',
        widgets: [
          {
            id: 'orders',
            type: 'table',
            title: 'Orders',
            position: { x: 0, y: 0, w: 6, h: 4 },
            datasetId: 'sales',
          },
          {
            id: 'chart',
            type: 'chart',
            title: 'Chart',
            position: { x: 6, y: 0, w: 6, h: 4 },
            datasetId: 'sales',
          },
        ],
      }),
      datasets: [
        {
          id: 'sales',
          rows: [
            { region: 'North', amount: 10 },
            { region: 'South', amount: 20 },
          ],
        },
      ],
    });

    // Global/filter-bar filter whose id happens to equal widget id "orders"
    deck.setFilters([
      {
        id: 'orders',
        field: 'region',
        operator: 'eq',
        value: 'North',
        scope: 'global',
        provenance: { source: 'filter-bar' },
      },
    ]);
    expect(deck.query({ datasetId: 'sales' }, 'orders').rows).toHaveLength(1);
    expect(deck.query({ datasetId: 'sales' }, 'orders').rows[0]?.region).toBe('North');

    // Cross-filter originating from widget "orders" is suppressed for "orders", applied to "chart"
    deck.setFilters([
      {
        id: 'orders',
        field: 'region',
        operator: 'eq',
        value: 'North',
        scope: 'global',
        provenance: { source: 'cross-filter', sourceWidgetId: 'orders', label: 'Orders' },
      },
    ]);
    expect(deck.query({ datasetId: 'sales' }, 'orders').rows).toHaveLength(2);
    expect(deck.query({ datasetId: 'sales' }, 'chart').rows).toHaveLength(1);
    expect(deck.query({ datasetId: 'sales' }, 'chart').rows[0]?.region).toBe('North');

    deck.destroy();
  });

  it('DK45: scopes getDistinctValues consistently with query filter scoping', () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk45',
        widgets: [
          { id: 'w1', type: 'table', title: 'W1', position: { x: 0, y: 0, w: 6, h: 3 }, datasetId: 'sales' },
          { id: 'w2', type: 'table', title: 'W2', position: { x: 6, y: 0, w: 6, h: 3 }, datasetId: 'sales' },
        ],
        filters: [
          {
            id: 'wf',
            field: 'region',
            operator: 'eq',
            value: 'North',
            scope: 'widget',
            targetWidgetIds: ['w1'],
          },
          {
            id: 'df-other',
            field: 'region',
            operator: 'eq',
            value: 'South',
            scope: 'dataset',
            targetDatasetId: 'other',
          },
        ],
      }),
      datasets: [
        {
          id: 'sales',
          rows: [
            { region: 'North', amount: 1 },
            { region: 'South', amount: 2 },
          ],
        },
        {
          id: 'other',
          rows: [{ region: 'South', amount: 3 }],
        },
      ],
    });

    // Dataset-level and untargeted sibling widget retain both values.
    expect(deck.getDistinctValues('sales', 'region')).toEqual(['North', 'South']);
    expect(deck.getDistinctValues('sales', 'region', 'w2')).toEqual(['North', 'South']);
    // Targeted widget reflects its scoped filter.
    expect(deck.getDistinctValues('sales', 'region', 'w1')).toEqual(['North']);
    // Other dataset reflects its dataset-scoped filter.
    expect(deck.getDistinctValues('other', 'region')).toEqual(['South']);

    deck.destroy();
  });

  it('DK46: clears invalid selectedWidgetId on undo/redo with a single store notification', () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk46',
        widgets: [
          { id: 'w1', type: 'kpi', title: 'One', position: { x: 0, y: 0, w: 4, h: 2 } },
        ],
      }),
      mode: 'edit',
    });

    const selectEvents: Array<string | null> = [];
    deck.on('widgetSelect', ({ widgetId }) => selectEvents.push(widgetId));

    const copy = deck.duplicateWidget('w1');
    expect(copy).not.toBeNull();
    expect(deck.getSelectedWidgetId()).toBe(copy!.id);
    selectEvents.length = 0;

    expect(deck.undo()).toBe(true);
    expect(deck.getSelectedWidgetId()).toBeNull();
    expect(selectEvents).toEqual([null]);

    // Deleting selected widget then redo after undo clears selection cleanly.
    deck.selectWidget('w1');
    expect(deck.removeWidget('w1')).toBe(true);
    expect(deck.undo()).toBe(true);
    deck.selectWidget('w1');
    selectEvents.length = 0;

    expect(deck.redo()).toBe(true);
    expect(deck.getSelectedWidgetId()).toBeNull();
    expect(selectEvents).toEqual([null]);

    // Direct DeckStore check: exactly one notification when undo reconciles selection.
    const store = new DeckStore(
      createDefaultConfig({
        id: 'dk46-store',
        widgets: [{ id: 'a', type: 'kpi', title: 'A', position: { x: 0, y: 0, w: 4, h: 2 } }],
      }),
      'edit'
    );
    store.addWidget({ id: 'b', type: 'kpi', title: 'B', position: { x: 4, y: 0, w: 4, h: 2 } });
    store.selectWidget('b');
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.undo()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getState().selectedWidgetId).toBeNull();

    deck.destroy();
  });

  it('DK47: detects overlaps between unassigned widgets and explicit page 1 widgets while allowing separate pages', () => {
    const overlapCfg = createDefaultConfig({
      id: 'dk47-overlap',
      pages: [
        { id: 'p1', title: 'Page 1' },
        { id: 'p2', title: 'Page 2' },
      ],
      widgets: [
        { id: 'unassigned', type: 'kpi', title: 'Unassigned', position: { x: 0, y: 0, w: 4, h: 2 } },
        { id: 'explicit-p1', type: 'kpi', title: 'Explicit P1', pageId: 'p1', position: { x: 0, y: 0, w: 4, h: 2 } },
        { id: 'on-p2', type: 'kpi', title: 'On P2', pageId: 'p2', position: { x: 0, y: 0, w: 4, h: 2 } },
      ],
    });

    const diags = diagnoseDeckConfig(overlapCfg);
    const overlaps = diags.filter((d) => d.code === 'OVERLAPPING_WIDGETS');
    expect(overlaps).toHaveLength(1);
    expect(overlaps[0]?.message).toContain('unassigned');
    expect(overlaps[0]?.message).toContain('explicit-p1');

    const separateCfg = createDefaultConfig({
      id: 'dk47-ok',
      pages: [
        { id: 'p1', title: 'Page 1' },
        { id: 'p2', title: 'Page 2' },
      ],
      widgets: [
        { id: 'unassigned', type: 'kpi', title: 'Unassigned', position: { x: 0, y: 0, w: 4, h: 2 } },
        { id: 'on-p2', type: 'kpi', title: 'On P2', pageId: 'p2', position: { x: 0, y: 0, w: 4, h: 2 } },
      ],
    });
    expect(diagnoseDeckConfig(separateCfg).filter((d) => d.code === 'OVERLAPPING_WIDGETS')).toHaveLength(0);
  });
});
