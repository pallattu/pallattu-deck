import { afterEach, describe, expect, it, vi } from 'vitest';

const mockSpies = vi.hoisted(() => ({
  tableUpdate: vi.fn(),
  tableDestroy: vi.fn(),
  chartUpdate: vi.fn(),
  chartDestroy: vi.fn(),
  ingestUpdate: vi.fn(),
  ingestDestroy: vi.fn(),
  exportUpdate: vi.fn(),
  exportDestroy: vi.fn(),
  scheduleUpdate: vi.fn(),
  scheduleDestroy: vi.fn(),
  deckMount: vi.fn(),
  deckDestroy: vi.fn(),
  deckSetMode: vi.fn(),
  deckSetTheme: vi.fn(),
  deckSetThemeTokens: vi.fn(),
  deckSetDensity: vi.fn(),
  deckSetShowToolbar: vi.fn(),
  deckRegisterDataset: vi.fn(),
  deckHandlers: new Map<string, (payload: unknown) => void>(),
  uiTabsUpdate: vi.fn(),
  uiTabsDestroy: vi.fn(),
}));

vi.mock('@pallattu/table', () => ({
  PallattuTable: class {
    constructor(
      public readonly host: HTMLElement,
      public readonly opts: Record<string, unknown>
    ) {}
    update = mockSpies.tableUpdate;
    destroy = mockSpies.tableDestroy;
  },
}));

vi.mock('@pallattu/charts', () => ({
  PallattuChart: class {
    constructor(
      public readonly host: HTMLElement,
      public readonly opts: Record<string, unknown>
    ) {}
    update = mockSpies.chartUpdate;
    destroy = mockSpies.chartDestroy;
  },
}));

vi.mock('@pallattu/ingest', () => ({
  PallattuIngest: class {
    constructor(
      public readonly host: HTMLElement,
      public readonly opts: Record<string, unknown>
    ) {}
    update = mockSpies.ingestUpdate;
    destroy = mockSpies.ingestDestroy;
  },
}));

vi.mock('@pallattu/export', () => ({
  PallattuExport: class {
    constructor(
      public readonly host: HTMLElement,
      public readonly opts: Record<string, unknown>
    ) {}
    update = mockSpies.exportUpdate;
    destroy = mockSpies.exportDestroy;
  },
}));

vi.mock('@pallattu/schedule', () => ({
  PallattuSchedule: class {
    constructor(
      public readonly host: HTMLElement,
      public readonly opts: Record<string, unknown>
    ) {}
    update = mockSpies.scheduleUpdate;
    destroy = mockSpies.scheduleDestroy;
  },
}));

vi.mock('@pallattu/deck', () => ({
  PallattuDeck: class {
    constructor(public readonly opts: Record<string, unknown>) {
      mockSpies.deckHandlers.clear();
    }
    on = (event: string, cb: (payload: unknown) => void) => {
      mockSpies.deckHandlers.set(event, cb);
    };
    mount = mockSpies.deckMount;
    destroy = mockSpies.deckDestroy;
    setMode = mockSpies.deckSetMode;
    setTheme = mockSpies.deckSetTheme;
    setThemeTokens = mockSpies.deckSetThemeTokens;
    setDensity = mockSpies.deckSetDensity;
    setShowToolbar = mockSpies.deckSetShowToolbar;
    registerDataset = mockSpies.deckRegisterDataset;
  },
}));

vi.mock('@pallattu/ui', () => ({
  PallattuTabs: class {
    constructor(
      public readonly host: HTMLElement,
      public readonly opts: Record<string, unknown>
    ) {}
    update = mockSpies.uiTabsUpdate;
    destroy = mockSpies.uiTabsDestroy;
  },
  PallattuAccordion: class {},
  PallattuStepper: class {},
  PallattuDialog: class {},
  PallattuMenu: class {},
  PallattuToastRegion: class {},
  PallattuKanban: class {},
  PallattuCalendar: class {},
  PallattuTimeline: class {},
  PallattuCommand: class {},
  PallattuSplitPane: class {},
  PallattuDatePicker: class {},
  PallattuCombobox: class {},
  PallattuTree: class {},
  PallattuSwitch: class {},
  PallattuCodeSnippet: class {},
  PallattuPopover: class {},
  PallattuTooltip: class {},
  PallattuSegmented: class {},
  PallattuChipGroup: class {},
  PallattuBreadcrumbs: class {},
  PallattuPagination: class {},
  PallattuSlider: class {},
  PallattuFileUpload: class {},
  PallattuAppShell: class {},
  PallattuBanner: class {},
  PallattuCarousel: class {},
  PallattuToolbar: class {},
  PallattuContextMenu: class {},
  PallattuRating: class {},
  PallattuOtpInput: class {},
  PallattuColorPicker: class {},
  PallattuTransfer: class {},
  PallattuBadge: class {
    update = mockSpies.uiTabsUpdate;
    destroy = mockSpies.uiTabsDestroy;
  },
  PallattuCallout: class {},
  PallattuStatStrip: class {},
  PallattuCard: class {},
  PallattuCardGrid: class {},
  PallattuEmptyState: class {},
  PallattuSkeleton: class {},
  PallattuProgress: class {},
  PallattuAvatar: class {},
  PallattuAvatarGroup: class {},
  PallattuDescriptionList: class {},
  PallattuKbd: class {},
  PallattuDivider: class {},
}));

import {
  pallattuChart,
  pallattuDeck,
  pallattuExport,
  pallattuIngest,
  pallattuSchedule,
  pallattuTable,
} from '../src/index.js';
import { pallattuBadge, pallattuKbd, pallattuTabs } from '../src/ui.js';

describe('@pallattu/svelte actions', () => {
  const originalDocument = globalThis.document;

  afterEach(() => {
    if (originalDocument === undefined) {
      Reflect.deleteProperty(globalThis, 'document');
    } else {
      globalThis.document = originalDocument;
    }
    vi.clearAllMocks();
  });

  it('safely returns no-op hooks during SSR when document is undefined', () => {
    Reflect.deleteProperty(globalThis, 'document');
    const fakeNode = {} as HTMLElement;
    const onInstance = vi.fn();

    const tableHook = pallattuTable(fakeNode, { rows: [], onInstance });
    const chartHook = pallattuChart(fakeNode, { type: 'bar', xField: 'x', yField: 'y', data: [], onInstance });
    const ingestHook = pallattuIngest(fakeNode, {
      schema: { fields: [{ key: 'id', type: 'string', required: true }] },
      onInstance,
    });
    const exportHook = pallattuExport(fakeNode, { onInstance });
    const scheduleHook = pallattuSchedule(fakeNode, { resources: [], tasks: [], onInstance });
    const deckHook = pallattuDeck(fakeNode, { mode: 'view', onInstance });

    for (const hook of [tableHook, chartHook, ingestHook, exportHook, scheduleHook, deckHook]) {
      expect(hook).toEqual({});
    }
    expect(onInstance).not.toHaveBeenCalled();
  });

  it('mounts, updates, and destroys Table, Chart, Ingest, and Export actions with live onInstance callbacks', () => {
    globalThis.document = {} as Document;
    const node = {} as HTMLElement;

    const onTable = vi.fn();
    const tAction = pallattuTable(node, { rows: [{ id: '1' }], onInstance: onTable });
    expect(onTable).toHaveBeenCalledTimes(1);
    expect(onTable.mock.calls[0]?.[0]).not.toBeNull();
    tAction.update?.({ rows: [{ id: '2' }], onInstance: onTable });
    expect(mockSpies.tableUpdate).toHaveBeenCalledWith({ rows: [{ id: '2' }] });
    tAction.destroy?.();
    expect(mockSpies.tableDestroy).toHaveBeenCalledTimes(1);
    expect(onTable).toHaveBeenLastCalledWith(null);

    const onChart = vi.fn();
    const cAction = pallattuChart(node, { type: 'bar', xField: 'a', yField: 'b', data: [], onInstance: onChart });
    expect(onChart).toHaveBeenCalledTimes(1);
    cAction.update?.({ type: 'line', xField: 'a', yField: 'b', data: [] });
    expect(mockSpies.chartUpdate).toHaveBeenCalledTimes(1);
    cAction.destroy?.();
    expect(mockSpies.chartDestroy).toHaveBeenCalledTimes(1);
    expect(onChart).toHaveBeenLastCalledWith(null);

    const onIngest = vi.fn();
    const iAction = pallattuIngest(node, {
      schema: { fields: [{ key: 'id', type: 'string', required: true }] },
      onInstance: onIngest,
    });
    iAction.update?.({ schema: { fields: [{ key: 'id', type: 'string', required: false }] } });
    expect(mockSpies.ingestUpdate).toHaveBeenCalledTimes(1);
    iAction.destroy?.();
    expect(mockSpies.ingestDestroy).toHaveBeenCalledTimes(1);

    const onExport = vi.fn();
    const eAction = pallattuExport(node, { defaultFormat: 'pdf', onInstance: onExport });
    eAction.update?.({ defaultFormat: 'pptx' });
    expect(mockSpies.exportUpdate).toHaveBeenCalledWith({ defaultFormat: 'pptx' });
    eAction.destroy?.();
    expect(mockSpies.exportDestroy).toHaveBeenCalledTimes(1);

    const onSchedule = vi.fn();
    const sAction = pallattuSchedule(node, { resources: [{ id: 'r1', label: 'A' }], tasks: [], onInstance: onSchedule });
    sAction.update?.({ resources: [{ id: 'r1', label: 'B' }], tasks: [] });
    expect(mockSpies.scheduleUpdate).toHaveBeenCalledTimes(1);
    sAction.destroy?.();
    expect(mockSpies.scheduleDestroy).toHaveBeenCalledTimes(1);
    expect(onSchedule).toHaveBeenLastCalledWith(null);
  });

  it('mounts PallattuDeck, forwards live event handlers, and applies reactive Studio updates', () => {
    globalThis.document = {} as Document;
    const node = {} as HTMLElement;
    const onModeA = vi.fn();
    const onModeB = vi.fn();
    const onDeck = vi.fn();

    const dAction = pallattuDeck(node, {
      mode: 'view',
      theme: 'light',
      density: 'comfortable',
      showToolbar: true,
      onModeChange: onModeA,
      onInstance: onDeck,
    });

    expect(mockSpies.deckMount).toHaveBeenCalledWith(node);
    expect(onDeck).toHaveBeenCalledTimes(1);

    mockSpies.deckHandlers.get('modeChange')?.({ mode: 'edit' });
    expect(onModeA).toHaveBeenCalledWith('edit');

    dAction.update?.({
      mode: 'edit',
      theme: 'dark',
      density: 'compact',
      showToolbar: false,
      datasets: [{ id: 'orders', rows: [{ id: '1' }] }],
      onModeChange: onModeB,
    });

    expect(mockSpies.deckSetMode).toHaveBeenCalledWith('edit');
    expect(mockSpies.deckSetTheme).toHaveBeenCalledWith('dark');
    expect(mockSpies.deckSetDensity).toHaveBeenCalledWith('compact');
    expect(mockSpies.deckSetShowToolbar).toHaveBeenCalledWith(false);
    expect(mockSpies.deckRegisterDataset).toHaveBeenCalledWith({ id: 'orders', rows: [{ id: '1' }] });

    mockSpies.deckHandlers.get('modeChange')?.({ mode: 'view' });
    expect(onModeB).toHaveBeenCalledWith('view');

    dAction.destroy?.();
    expect(mockSpies.deckDestroy).toHaveBeenCalledTimes(1);
    expect(onDeck).toHaveBeenLastCalledWith(null);
  });

  it('mounts, updates, and destroys @pallattu/svelte/ui actions safely across SSR and DOM', () => {
    Reflect.deleteProperty(globalThis, 'document');
    expect(pallattuTabs({} as HTMLElement, { items: [] })).toEqual({});

    globalThis.document = {} as Document;
    const node = {} as HTMLElement;
    const onUi = vi.fn();
    const uiAction = pallattuTabs(node, {
      items: [{ id: 'a', label: 'A', content: 'Alpha' }],
      onInstance: onUi,
    });
    expect(onUi).toHaveBeenCalledTimes(1);
    uiAction.update?.({ items: [{ id: 'a', label: 'B', content: 'Beta' }] });
    expect(mockSpies.uiTabsUpdate).toHaveBeenCalledTimes(1);
    uiAction.destroy?.();
    expect(mockSpies.uiTabsDestroy).toHaveBeenCalledTimes(1);
    expect(onUi).toHaveBeenLastCalledWith(null);

    Reflect.deleteProperty(globalThis, 'document');
    expect(pallattuKbd({} as HTMLElement, { keys: ['Cmd', 'K'] })).toEqual({});

    globalThis.document = {} as Document;
    const badgeAction = pallattuBadge(node, { label: 'Live', tone: 'success' });
    badgeAction.update?.({ label: 'Updated', tone: 'info' });
    badgeAction.destroy?.();
    expect(mockSpies.uiTabsUpdate).toHaveBeenCalledTimes(2);
    expect(mockSpies.uiTabsDestroy).toHaveBeenCalledTimes(2);
  });

  it('forwards stable rowKey, edit rejection/persistence callbacks, update, and destroy via table action', () => {
    globalThis.document = {} as Document;
    const node = {} as HTMLElement;
    const onInstance = vi.fn();
    const initialRows = [
      { id: 'ORD-1', account: 'Northstar', amount: 1200 },
      { id: 'ORD-2', account: 'Harbor', amount: 850 },
    ];
    const onBeforeEditCommit = vi.fn(async (changes: Array<{ columnKey: string; nextValue: unknown }>) =>
      !changes.some((c) => c.columnKey === 'amount' && Number(c.nextValue) < 0)
    );
    const onCellEdit = vi.fn();

    const action = pallattuTable(node, {
      rows: initialRows,
      rowKey: 'id',
      editable: true,
      onBeforeEditCommit,
      onCellEdit,
      onInstance,
    });

    expect(onInstance).toHaveBeenCalledTimes(1);
    // Presentation update keeps same rows reference
    action.update?.({
      rows: initialRows,
      rowKey: 'id',
      editable: true,
      density: 'compact',
      onBeforeEditCommit,
      onCellEdit,
      onInstance,
    });
    expect(mockSpies.tableUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ rows: initialRows, rowKey: 'id', density: 'compact' })
    );

    // Controlled refresh replaces rows reference
    const refreshedRows = [
      { id: 'ORD-1', account: 'Northstar', amount: 1450 },
      { id: 'ORD-2', account: 'Harbor', amount: 850 },
    ];
    action.update?.({
      rows: refreshedRows,
      rowKey: 'id',
      editable: true,
      onBeforeEditCommit,
      onCellEdit,
      onInstance,
    });
    expect(mockSpies.tableUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ rows: refreshedRows, rowKey: 'id' })
    );

    action.destroy?.();
    expect(mockSpies.tableDestroy).toHaveBeenCalledTimes(1);
    expect(onInstance).toHaveBeenLastCalledWith(null);
  });

});
