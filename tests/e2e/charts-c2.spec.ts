import { expect, test } from '@playwright/test';

const PACKED_BASE = 'http://127.0.0.1:4179';

test('C2: zoom/pan, reset, navigator, crosshair, shared tooltip, annotations, drill-through, and state restore', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto(`${PACKED_BASE}/charts-only.html`);

  const result = await page.evaluate(async () => {
    const mod = await import('@pallattu/charts');
    const host = document.createElement('div');
    host.style.width = '640px';
    host.style.height = '340px';
    document.body.appendChild(host);

    const data = Array.from({ length: 12 }, (_, i) => ({
      month: `M${i + 1}`,
      revenue: 100 + i * 25,
      profit: 30 + i * 10,
    }));

    const drillEvents: unknown[] = [];
    const rangeEvents: unknown[] = [];
    const stateSnapshots: unknown[] = [];
    const syncLog: string[] = [];

    const syncAdapter = mod.createChartTableSyncAdapter({
      applyTableFilter: (field: string, val: unknown) => syncLog.push(`${field}=${String(val)}`),
      applyChartSelection: () => {},
    });

    const chart = new mod.PallattuChart(host, {
      type: 'line',
      data,
      xField: 'month',
      series: [
        { key: 'revenue', label: 'Revenue' },
        { key: 'profit', label: 'Profit' },
      ],
      interactiveZoom: true,
      showNavigator: true,
      crosshair: true,
      sharedTooltip: true,
      annotations: [
        { id: 'target-band', type: 'band', axis: 'y', from: 150, to: 250, label: 'Target' },
        { id: 'launch-line', type: 'line', axis: 'x', value: 'M6', label: 'Launch' },
        { id: 'peak-point', type: 'point', value: 'M12', yValue: 375, label: 'Peak' },
      ],
      onSelect: (ev: any) => syncAdapter.handleChartSelect(ev),
      onDrillThrough: (ev: any) => drillEvents.push(ev),
      onRangeSelect: (sel: any) => rangeEvents.push(sel),
      onStateChange: (s: any) => stateSnapshots.push(s),
    });

    // 1. Verify annotations + navigator rendered
    const annotationCount = host.querySelectorAll('[data-pc-annotation]').length;
    const hasNavigator = Boolean(host.querySelector('[data-pc-navigator="true"]'));

    // 2. Hover plot to trigger crosshair + shared tooltip
    const svg = host.querySelector('svg')!;
    const svgRect = svg.getBoundingClientRect();
    svg.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        clientX: svgRect.left + svgRect.width * 0.5,
        clientY: svgRect.top + svgRect.height * 0.5,
      })
    );
    const crosshairVisible =
      (host.querySelector('[data-pc-crosshair="true"]') as SVGElement | null)?.style.display !==
      'none';
    const tooltipText =
      (host.querySelector('.pc-chart-tooltip') as HTMLElement | null)?.textContent ?? '';

    // 3. Keyboard zoom in (+), pan (ArrowRight), and verify reset button appears
    const canvas = host.querySelector('.pc-chart-canvas') as HTMLElement;
    canvas.focus();
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: '+', bubbles: true }));
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    const zoomedState = chart.getState();
    const resetBtnVisible =
      (host.querySelector('[data-pc-reset-zoom="true"]') as HTMLElement | null)?.style.display !==
      'none';

    // 4. Drill-through via Shift+Enter on a data point
    const firstDot = host.querySelector('circle[role="button"]') as SVGElement | null;
    firstDot?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true })
    );
    firstDot?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    // 5. Save JSON state and restore into a brand-new chart instance
    const savedJson = JSON.stringify(chart.getState());
    const host2 = document.createElement('div');
    host2.style.width = '640px';
    host2.style.height = '340px';
    document.body.appendChild(host2);
    const restored = new mod.PallattuChart(host2, {
      type: 'line',
      data,
      xField: 'month',
      series: [
        { key: 'revenue', label: 'Revenue' },
        { key: 'profit', label: 'Profit' },
      ],
      interactiveZoom: true,
      initialState: JSON.parse(savedJson),
    });
    const restoredState = restored.getState();

    // 6. Click Reset zoom button on original chart
    (host.querySelector('[data-pc-reset-zoom="true"]') as HTMLButtonElement).click();
    const afterResetViewport = chart.getState().viewport;

    chart.destroy();
    restored.destroy();
    host.remove();
    host2.remove();

    return {
      annotationCount,
      hasNavigator,
      crosshairVisible,
      tooltipText,
      zoomedViewport: zoomedState.viewport,
      resetBtnVisible,
      drillCount: drillEvents.length,
      syncLog,
      restoredViewport: restoredState.viewport,
      restoredSelected: restoredState.selectedCategory,
      afterResetViewport,
      stateChangeCount: stateSnapshots.length,
    };
  });

  expect(result.annotationCount).toBe(3);
  expect(result.hasNavigator).toBe(true);
  expect(result.crosshairVisible).toBe(true);
  expect(result.tooltipText).toContain('Revenue');
  expect(result.tooltipText).toContain('Profit');
  expect(result.zoomedViewport.end - result.zoomedViewport.start).toBeLessThan(0.95);
  expect(result.resetBtnVisible).toBe(true);
  expect(result.drillCount).toBe(1);
  expect(result.syncLog.length).toBe(1);
  expect(result.restoredViewport).toEqual(result.zoomedViewport);
  expect(result.restoredSelected).toBeDefined();
  expect(result.afterResetViewport).toEqual({ start: 0, end: 1 });
  expect(result.stateChangeCount).toBeGreaterThanOrEqual(3);
  expect(errors).toEqual([]);
});

test('UX3.1: zoomed + selected overlay buttons sit in a non-overlapping flex cluster and stay keyboard focusable', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4173');
  await page.waitForSelector('.pd-root');

  const result = await page.evaluate(async () => {
    const { Chart } = await import('/packages/charts/src/index.ts');
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:0;top:0;width:480px;height:280px;background:#fff;z-index:9999;';
    document.body.appendChild(host);

    const chart = new Chart(host, {
      type: 'bar',
      xField: 'm',
      yField: 'v',
      data: [
        { m: 'Jan', v: 10 },
        { m: 'Feb', v: 20 },
        { m: 'Mar', v: 15 },
        { m: 'Apr', v: 25 },
      ],
      interactiveZoom: true,
      pointSelection: { enabled: true },
      messages: {
        clearSelection: 'Clear all selected data points',
        resetZoom: 'Reset chart zoom',
      },
      initialState: {
        viewport: { start: 0.1, end: 0.7 },
        selectedPointKeys: ['0', '1'],
      },
    });

    const clearBtn = host.querySelector('[data-pc-clear-selection="true"]') as HTMLButtonElement;
    const resetBtn = host.querySelector('[data-pc-reset-zoom="true"]') as HTMLButtonElement;
    const r1 = clearBtn.getBoundingClientRect();
    const r2 = resetBtn.getBoundingClientRect();
    const overlaps = !(
      r1.right <= r2.left ||
      r1.left >= r2.right ||
      r1.bottom <= r2.top ||
      r1.top >= r2.bottom
    );

    clearBtn.focus();
    const clearFocused = document.activeElement === clearBtn;
    const clearOutline = getComputedStyle(clearBtn).outlineStyle;
    resetBtn.focus();
    const resetFocused = document.activeElement === resetBtn;

    const out = {
      clearVisible: r1.width > 0 && r1.height > 0,
      resetVisible: r2.width > 0 && r2.height > 0,
      overlaps,
      clearFocused,
      clearOutline,
      resetFocused,
      inCluster: Boolean(
        clearBtn.closest('[data-pc-overlay-actions="true"]') &&
          resetBtn.closest('[data-pc-overlay-actions="true"]')
      ),
    };
    chart.destroy();
    host.remove();
    return out;
  });

  expect(result.inCluster).toBe(true);
  expect(result.clearVisible).toBe(true);
  expect(result.resetVisible).toBe(true);
  expect(result.overlaps).toBe(false);
  expect(result.clearFocused).toBe(true);
  expect(result.resetFocused).toBe(true);
});

test('UX3.2: structured tooltips adapt to light/dark themes and flip cleanly at chart edges', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4173');
  await page.waitForSelector('.pd-root');

  const result = await page.evaluate(async () => {
    const { Chart } = await import('/packages/charts/src/index.ts');
    const host = document.createElement('div');
    host.style.cssText =
      'position:fixed;left:0;top:0;width:440px;height:260px;--pd-surface-overlay:#f8fafc;--pd-text:#0f172a;--pd-border:#cbd5e1;z-index:9999;';
    document.body.appendChild(host);

    const chart = new Chart(host, {
      type: 'line',
      xField: 'm',
      series: [
        { key: 'a', label: 'Revenue' },
        { key: 'b', label: 'Cost' },
      ],
      data: [
        { m: 'Jan', a: 120, b: 80 },
        { m: 'Feb', a: 180, b: 95 },
        { m: 'Mar', a: 210, b: 110 },
        { m: 'Apr', a: 260, b: 130 },
      ],
      sharedTooltip: true,
    });

    const svg = host.querySelector('svg')!;
    const svgRect = svg.getBoundingClientRect();

    // Hover near right + top edge to verify flipping
    svg.dispatchEvent(
      new PointerEvent('pointermove', {
        clientX: svgRect.right - 24,
        clientY: svgRect.top + 16,
        bubbles: true,
      })
    );

    const tooltip = host.querySelector('.pc-chart-tooltip') as HTMLElement;
    const lightBg = getComputedStyle(tooltip).backgroundColor;
    const placementEdge = tooltip.dataset.pcTooltipPlacement ?? '';
    const hasHeader = Boolean(tooltip.querySelector('.pc-tooltip-header'));
    const swatchCount = tooltip.querySelectorAll('.pc-tooltip-swatch').length;
    const valEl = tooltip.querySelector('.pc-tooltip-value') as HTMLElement | null;
    const valFvn = valEl ? getComputedStyle(valEl).fontVariantNumeric : '';

    const hostRect = host.getBoundingClientRect();
    const tipRect = tooltip.getBoundingClientRect();
    const insideBounds =
      tipRect.left >= hostRect.left - 1 &&
      tipRect.right <= hostRect.right + 1 &&
      tipRect.top >= hostRect.top - 1 &&
      tipRect.bottom <= hostRect.bottom + 1;

    // Switch host tokens to dark surface-overlay
    host.style.setProperty('--pd-surface-overlay', '#1e293b');
    const darkBg = getComputedStyle(tooltip).backgroundColor;

    chart.destroy();
    host.remove();
    return { lightBg, darkBg, placementEdge, hasHeader, swatchCount, valFvn, insideBounds };
  });

  expect(result.hasHeader).toBe(true);
  expect(result.swatchCount).toBe(2);
  expect(result.valFvn).toContain('tabular-nums');
  expect(result.placementEdge).toBe('bottom-left');
  expect(result.insideBounds).toBe(true);
  expect(result.lightBg).not.toBe(result.darkBg);
});

test('UX3.3: hover and focus series de-emphasis works on multi-series SVG and canvas charts', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('http://127.0.0.1:4173');
  await page.waitForSelector('.pd-root');

  const result = await page.evaluate(async () => {
    const { Chart } = await import('/packages/charts/src/index.ts');
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#fff;padding:16px;';
    document.body.appendChild(host);

    const svgHost = document.createElement('div');
    svgHost.style.cssText = 'width:460px;height:240px;';
    const offHost = document.createElement('div');
    offHost.style.cssText = 'width:460px;height:240px;';
    const canvasHost = document.createElement('div');
    canvasHost.style.cssText = 'width:460px;height:240px;';
    host.append(svgHost, offHost, canvasHost);

    const data = [
      { q: 'Q1', rev: 120, cost: 80 },
      { q: 'Q2', rev: 180, cost: 110 },
      { q: 'Q3', rev: 150, cost: 95 },
    ];
    const series = [
      { key: 'rev', label: 'Revenue' },
      { key: 'cost', label: 'Cost' },
    ];

    const svgChart = new Chart(svgHost, { type: 'bar', xField: 'q', data, series, showLegend: true });
    const offChart = new Chart(offHost, {
      type: 'bar',
      xField: 'q',
      data,
      series,
      showLegend: true,
      hoverDeemphasis: false,
    });
    const canvasChart = new Chart(canvasHost, {
      type: 'line',
      renderer: 'canvas',
      xField: 'q',
      data,
      series,
      showLegend: true,
    });

    // Hover a bar in SVG chart
    const revBar = svgHost.querySelector<SVGElement>('[data-series-key="rev"]')!;
    revBar.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    const svgActiveOnHover = svgHost.querySelector('svg')!.getAttribute('data-pc-active-series');
    const costDimmedCount = svgHost.querySelectorAll('svg .pc-series-dimmed[data-series-key="cost"]').length;
    revBar.dispatchEvent(new PointerEvent('pointerout', { bubbles: true }));
    const svgActiveAfterLeave = svgHost.querySelector('svg')!.getAttribute('data-pc-active-series');

    // Keyboard focus on SVG legend button
    const costLegendBtn = svgHost.querySelector<HTMLButtonElement>('[data-pc-legend-series="cost"]')!;
    costLegendBtn.focus();
    const svgActiveOnLegendFocus = svgHost.querySelector('svg')!.getAttribute('data-pc-active-series');
    const revDimmedOnLegendFocus = svgHost.querySelectorAll('svg .pc-series-dimmed[data-series-key="rev"]').length;
    costLegendBtn.blur();
    const svgActiveAfterBlur = svgHost.querySelector('svg')!.getAttribute('data-pc-active-series');

    // Disabled opt-out chart does not dim
    const offBar = offHost.querySelector<SVGElement>('[data-series-key="rev"]')!;
    offBar.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    const offActive = offHost.querySelector('svg')!.getAttribute('data-pc-active-series');

    // Canvas chart legend focus activates & clears data-pc-active-series
    const canvasLegendBtn = canvasHost.querySelector<HTMLButtonElement>('[data-pc-legend-series="rev"]')!;
    canvasLegendBtn.focus();
    const canvasActiveOnFocus = canvasHost.querySelector('.pc-chart-canvas svg')!.getAttribute('data-pc-active-series');
    canvasLegendBtn.blur();
    const canvasActiveAfterBlur = canvasHost.querySelector('.pc-chart-canvas svg')!.getAttribute('data-pc-active-series');

    svgChart.destroy();
    offChart.destroy();
    canvasChart.destroy();
    host.remove();

    return {
      svgActiveOnHover,
      costDimmedCount,
      svgActiveAfterLeave,
      svgActiveOnLegendFocus,
      revDimmedOnLegendFocus,
      svgActiveAfterBlur,
      offActive,
      canvasActiveOnFocus,
      canvasActiveAfterBlur,
    };
  });

  expect(result.svgActiveOnHover).toBe('rev');
  expect(result.costDimmedCount).toBeGreaterThanOrEqual(3);
  expect(result.svgActiveAfterLeave).toBeNull();
  expect(result.svgActiveOnLegendFocus).toBe('cost');
  expect(result.revDimmedOnLegendFocus).toBeGreaterThanOrEqual(3);
  expect(result.svgActiveAfterBlur).toBeNull();
  expect(result.offActive).toBeNull();
  expect(result.canvasActiveOnFocus).toBe('rev');
  expect(result.canvasActiveAfterBlur).toBeNull();
  expect(errors).toEqual([]);
});
