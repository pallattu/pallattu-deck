import { describe, expect, it, vi } from 'vitest';
import {
  appendOrUpdateAnnotation,
  createAnnotationFromPlotClick,
  createChartSync,
  removeAnnotationById,
  resolveInteractiveAnnotationConfig,
  resolveRangeBandBounds,
  type ChartHoverEvent,
  type ChartRangeSelection,
  type ChartSyncTarget,
  type ChartViewport,
} from '../src/index.js';

function createMockSyncChart(options: { supportRangeHighlight?: boolean } = {}) {
  const hoverListeners = new Set<(ev: ChartHoverEvent | null) => void>();
  const viewportListeners = new Set<(vp: ChartViewport) => void>();
  const rangeListeners = new Set<(sel: ChartRangeSelection | null) => void>();

  const setExternalCrosshair = vi.fn();
  const setExternalRange = options.supportRangeHighlight === false
    ? undefined
    : vi.fn((sel: ChartRangeSelection | null) => {
        // Simulate even a misbehaving target that echoes synchronously
        for (const cb of rangeListeners) cb(sel);
      });
  const setViewport = vi.fn((vp: ChartViewport) => {
    for (const cb of viewportListeners) cb(vp);
  });

  const target: ChartSyncTarget = {
    setExternalCrosshair,
    ...(setExternalRange ? { setExternalRange } : {}),
    subscribeHover(listener) {
      hoverListeners.add(listener);
      return () => hoverListeners.delete(listener);
    },
    setViewport,
    subscribeViewport(listener) {
      viewportListeners.add(listener);
      return () => viewportListeners.delete(listener);
    },
    subscribeRange(listener) {
      rangeListeners.add(listener);
      return () => rangeListeners.delete(listener);
    },
  };

  return {
    target,
    setExternalCrosshair,
    setExternalRange,
    setViewport,
    emitHover(ev: ChartHoverEvent | null) {
      for (const cb of hoverListeners) cb(ev);
    },
    emitViewport(vp: ChartViewport) {
      for (const cb of viewportListeners) cb(vp);
    },
    emitRange(sel: ChartRangeSelection | null) {
      for (const cb of rangeListeners) cb(sel);
    },
  };
}

describe('createChartSync', () => {
  it('broadcasts hover events across sibling charts without echoing back to source', () => {
    const sync = createChartSync();
    const a = createMockSyncChart();
    const b = createMockSyncChart();
    const c = createMockSyncChart();

    sync.attach(a.target, 'chart-a');
    sync.attach(b.target, 'chart-b');
    sync.attach(c.target, 'chart-c');

    const hoverEv: ChartHoverEvent = { xValue: '2026-03', index: 2, fraction: 0.4 };
    a.emitHover(hoverEv);

    expect(a.setExternalCrosshair).not.toHaveBeenCalled();
    expect(b.setExternalCrosshair).toHaveBeenCalledWith(hoverEv);
    expect(c.setExternalCrosshair).toHaveBeenCalledWith(hoverEv);

    a.emitHover(null);
    expect(b.setExternalCrosshair).toHaveBeenLastCalledWith(null);
    expect(c.setExternalCrosshair).toHaveBeenLastCalledWith(null);
  });

  it('suppresses viewport echo loops across synced charts', () => {
    const sync = createChartSync({ syncHover: true, syncViewport: true });
    const a = createMockSyncChart();
    const b = createMockSyncChart();

    sync.attach(a.target, 'a');
    sync.attach(b.target, 'b');

    a.emitViewport({ start: 0.25, end: 0.75 });

    expect(a.setViewport).not.toHaveBeenCalled();
    expect(b.setViewport).toHaveBeenCalledTimes(1);
    expect(b.setViewport).toHaveBeenCalledWith({ start: 0.25, end: 0.75 });
  });

  it('syncs full brushed range via setExternalRange, clears on null, keeps hover working, avoids loops, and stops after detach/destroy', () => {
    const sync = createChartSync({ syncBrush: true });
    const a = createMockSyncChart();
    const b = createMockSyncChart();
    const legacy = createMockSyncChart({ supportRangeHighlight: false });

    const detachA = sync.attach(a.target, 'a');
    sync.attach(b.target, 'b');
    sync.attach(legacy.target, 'legacy');
    expect(sync.getMemberIds()).toEqual(['a', 'b', 'legacy']);

    const range: ChartRangeSelection = {
      start: 'Feb',
      end: 'Apr',
      startIndex: 1,
      endIndex: 3,
      data: [{ month: 'Feb' }, { month: 'Mar' }, { month: 'Apr' }],
    };
    a.emitRange(range);

    expect(a.setExternalRange).not.toHaveBeenCalled();
    expect(b.setExternalRange).toHaveBeenCalledTimes(1);
    expect(b.setExternalRange).toHaveBeenCalledWith(range);
    expect(b.setExternalCrosshair).not.toHaveBeenCalled();
    // Legacy target without setExternalRange falls back cleanly to setExternalCrosshair
    expect(legacy.setExternalCrosshair).toHaveBeenCalledWith({
      xValue: 'Feb',
      index: 1,
      fraction: 0.5,
    });

    // Hover continues working independently while a range highlight is active
    a.emitHover({ xValue: 'Mar', index: 2, fraction: 0.5 });
    expect(b.setExternalCrosshair).toHaveBeenCalledWith({
      xValue: 'Mar',
      index: 2,
      fraction: 0.5,
    });
    expect(b.setExternalRange).toHaveBeenCalledTimes(1);

    // Clearing selection clears the range highlight across linked charts
    a.emitRange(null);
    expect(b.setExternalRange).toHaveBeenLastCalledWith(null);
    expect(a.setExternalRange).not.toHaveBeenCalled();

    detachA();
    expect(sync.getMemberIds()).toEqual(['b', 'legacy']);

    a.emitHover({ xValue: 'May', index: 4, fraction: 0.8 });
    expect(b.setExternalCrosshair).toHaveBeenCalledTimes(1);

    sync.destroy();
    expect(sync.getMemberIds()).toEqual([]);
    b.emitHover({ xValue: 'Jun', index: 5, fraction: 1 });
  });
});

describe('resolveRangeBandBounds', () => {
  it('computes full range geometry from matched values, falls back to indices, enforces minWidth, and handles null', () => {
    const xs = [20, 120, 220, 320, 420];
    const cats = ['Jan', 'Feb', 'Mar', 'Apr', 'May'];

    expect(
      resolveRangeBandBounds(null, {
        plotW: 440,
        datumCount: 5,
        fullSliceStartIndex: 0,
        findXByValue: () => 20,
        getXBySliceIndex: (i) => xs[i] ?? null,
      })
    ).toBeNull();

    const exact = resolveRangeBandBounds(
      { start: 'Feb', end: 'Apr', startIndex: 1, endIndex: 3, data: [] },
      {
        plotW: 440,
        datumCount: 5,
        fullSliceStartIndex: 0,
        findXByValue: (v) => {
          const idx = cats.indexOf(String(v));
          return idx >= 0 ? xs[idx]! : null;
        },
        getXBySliceIndex: (i) => xs[i] ?? null,
      }
    );
    expect(exact).toEqual({ x: 120, width: 200 });

    const byIndex = resolveRangeBandBounds(
      { start: 'MissingStart', end: 'MissingEnd', startIndex: 11, endIndex: 13, data: [] },
      {
        plotW: 440,
        datumCount: 5,
        fullSliceStartIndex: 10,
        findXByValue: () => null,
        getXBySliceIndex: (i) => xs[i] ?? null,
      }
    );
    expect(byIndex).toEqual({ x: 120, width: 200 });

    const narrow = resolveRangeBandBounds(
      { start: 'Mar', end: 'Mar', startIndex: 2, endIndex: 2, data: [] },
      {
        plotW: 440,
        datumCount: 5,
        fullSliceStartIndex: 0,
        findXByValue: () => 220,
        getXBySliceIndex: () => 220,
        minBandWidth: 8,
      }
    );
    expect(narrow).toEqual({ x: 216, width: 8 });
  });
});

describe('interactive annotations helpers', () => {
  it('resolves modifier defaults based on onSelect presence', () => {
    expect(resolveInteractiveAnnotationConfig(false, false).enabled).toBe(false);
    expect(resolveInteractiveAnnotationConfig(true, false)).toMatchObject({
      enabled: true,
      mode: 'line',
      axis: 'x',
      requireModifier: false,
    });
    expect(resolveInteractiveAnnotationConfig(true, true).requireModifier).toBe(true);
    expect(
      resolveInteractiveAnnotationConfig(
        { mode: 'point', axis: 'y', color: '#dc2626', requireModifier: false },
        true
      )
    ).toMatchObject({
      enabled: true,
      mode: 'point',
      axis: 'y',
      color: '#dc2626',
      requireModifier: false,
    });
  });

  it('creates, updates, and removes deterministic annotations', () => {
    const cfg = resolveInteractiveAnnotationConfig({ mode: 'point', color: '#0ea5e9' });
    const first = createAnnotationFromPlotClick({
      config: cfg,
      xValue: '2026-03',
      yValue: 142.346,
      existing: [],
    });
    expect(first).toEqual({
      id: 'ann-1',
      type: 'point',
      axis: 'y',
      value: '2026-03',
      yValue: 142.35,
      label: '2026-03: 142.35',
      color: '#0ea5e9',
    });

    let list = appendOrUpdateAnnotation([], first);
    const second = createAnnotationFromPlotClick({
      config: resolveInteractiveAnnotationConfig({ axis: 'y', color: '#16a34a' }),
      xValue: '2026-04',
      yValue: 99.123,
      existing: list,
    });
    expect(second.id).toBe('ann-2');
    expect(second.axis).toBe('y');
    expect(second.value).toBe(99.12);

    list = appendOrUpdateAnnotation(list, second);
    expect(list).toHaveLength(2);

    list = removeAnnotationById(list, 'ann-1');
    expect(list.map((a) => a.id)).toEqual(['ann-2']);
  });
});
