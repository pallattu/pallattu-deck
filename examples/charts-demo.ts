import {
  Chart,
  createChartTableSyncAdapter,
  type ChartOptions,
  type ChartType,
  type DataLabelMode,
  type DataLabelPosition,
  type SeriesCurveType,
  type SeriesMarkerShape,
} from '@pallattu/charts';
import { salesRows } from './sales-demo-data.js';

export interface StandaloneChartsOptions {
  showToast?: (message: string) => void;
  mountedCharts?: Chart[];
}

let advancedChartPromise: Promise<void> | null = null;
function loadAdvancedChartDemos(): Promise<void> {
  if (!advancedChartPromise) {
    advancedChartPromise = import('./charts-advanced-demos.js').then((m) =>
      m.mountAdvancedChartDemos()
    );
  }
  return advancedChartPromise;
}

let chartsInitialized = false;
const localCharts: Chart[] = [];
export function initStandaloneCharts(options?: StandaloneChartsOptions): Chart[] {
  const showToast = options?.showToast ?? (() => undefined);
  const mountedDemoCharts = options?.mountedCharts ?? localCharts;
  void loadAdvancedChartDemos();
  if (chartsInitialized) return mountedDemoCharts;
  chartsInitialized = true;

  // Featured Interactive Explorer (C1 + C2 + C3)
  const explorerData = Array.from({ length: 18 }, (_, i) => {
    const monthNum = (i % 12) + 1;
    const year = 2025 + Math.floor(i / 12);
    return {
      month: `${year}-${String(monthNum).padStart(2, '0')}`,
      revenue: Math.round(95000 + i * 9500 + Math.sin(i * 0.9) * 18000),
      margin: Number((0.28 + Math.cos(i * 0.6) * 0.08 + i * 0.004).toFixed(3)),
    };
  });

  const syncStatusEl = document.getElementById('explorer-sync-status');
  const explorerTableHost = document.getElementById('standalone-explorer-table');
  let explorerTable: import('@pallattu/table').Table | null = null;
  if (explorerTableHost) {
    void import('@pallattu/table').then(({ Table }) => {
      explorerTable = new Table(explorerTableHost, {
        rows: explorerData,
        rowKey: 'month',
        searchable: false,
        exportable: false,
        selectable: true,
        columns: [
          { key: 'month', label: 'Month', width: 110 },
          { key: 'revenue', label: 'Revenue', align: 'right', valueFormat: 'currency', width: 130 },
          { key: 'margin', label: 'Gross Margin', align: 'right', valueFormat: 'percent', width: 120 },
        ],
      });
    });
  }

  let explorerChart!: Chart;
  const explorerSync = createChartTableSyncAdapter({
    applyTableFilter(field, value) {
      if (!explorerTable) return;
      if (value === undefined || value === null) {
        explorerTable.setColumnFilter(field, null);
        if (syncStatusEl) syncStatusEl.textContent = `Showing all ${explorerData.length} months`;
      } else {
        explorerTable.setColumnFilter(field, { type: 'set', values: [String(value)] });
        if (syncStatusEl) syncStatusEl.textContent = `Filtered to ${String(value)}`;
      }
    },
    applyTableRange(field, values) {
      if (!explorerTable) return;
      if (values.length === 0) {
        explorerTable.setColumnFilter(field, null);
        if (syncStatusEl) syncStatusEl.textContent = `Showing all ${explorerData.length} months`;
      } else {
        explorerTable.setColumnFilter(field, {
          type: 'set',
          values: values.map((v) => String(v)),
        });
        if (syncStatusEl) {
          syncStatusEl.textContent = `Brushed ${values.length} months (${String(values[0])} .. ${String(values[values.length - 1])})`;
        }
      }
    },
    applyChartSelection(category) {
      explorerChart?.setSelectedCategory(category);
    },
  });

  explorerChart = new Chart(document.getElementById('standalone-explorer')!, {
    type: 'combo',
    xField: 'month',
    yAxis: { title: 'Revenue', valueFormat: 'currency' },
    y2Axis: { title: 'Gross Margin', valueFormat: 'percent' },
    series: [
      { key: 'revenue', label: 'Revenue', type: 'bar', color: '#2563eb' },
      { key: 'margin', label: 'Gross Margin', type: 'line', yAxis: 'right', color: '#10b981' },
    ],
    interactiveZoom: true,
    showNavigator: true,
    brushSelection: true,
    crosshair: true,
    sharedTooltip: true,
    annotations: [
      { id: 'target-zone', type: 'band', axis: 'y', from: 160000, to: 210000, label: 'Target Band', color: '#10b981' },
      { id: 'v2-launch', type: 'line', axis: 'x', value: '2025-09', label: 'v2 Launch', color: '#f59e0b' },
    ],
    onSelect: (ev) => explorerSync.handleChartSelect(ev),
    onRangeSelect: (range) => explorerSync.handleChartRangeSelect('month', range),
    onDrillThrough: (ev) => showToast(`Chart drill-through: ${ev.field} = ${String(ev.value)}`),
    data: explorerData,
  });

  document.getElementById('btn-explorer-clear-sync')?.addEventListener('click', () => {
    explorerSync.clear('month');
    explorerChart.clearSelection();
    if (syncStatusEl) syncStatusEl.textContent = `Showing all ${explorerData.length} months`;
  });

  document.getElementById('btn-export-explorer-svg')?.addEventListener('click', () => {
    explorerChart.downloadSvg('pallattu-explorer.svg');
    showToast('Downloaded self-contained SVG');
  });
  document.getElementById('btn-export-explorer-png')?.addEventListener('click', async () => {
    await explorerChart.downloadPng('pallattu-explorer.png', 2);
    showToast('Downloaded 2x PNG');
  });

  // 10,000-Point Downsampling Demo (C3)
  const denseData = Array.from({ length: 10000 }, (_, i) => ({
    sample: i,
    latency: Math.round(45 + Math.sin(i / 180) * 20 + Math.cos(i / 37) * 8),
  }));
  denseData[3120]!.latency = 195;
  denseData[7450]!.latency = 12;

  const denseChart = new Chart(document.getElementById('standalone-dense')!, {
    type: 'line',
    xField: 'sample',
    xAxis: { type: 'linear', title: 'Sample Index' },
    yAxis: { title: 'Latency (ms)' },
    series: [{ key: 'latency', label: 'P95 Latency', color: '#0ea5e9' }],
    crosshair: true,
    sharedTooltip: true,
    data: denseData,
  });
  const denseMeta = denseChart.getRenderMeta();
  const denseBadge = document.getElementById('dense-meta-badge');
  if (denseBadge && denseMeta.downsampled) {
    denseBadge.textContent = `${denseMeta.renderedCount} of ${denseMeta.originalCount.toLocaleString()} pts (${denseMeta.strategy})`;
  }
  mountedDemoCharts.push(explorerChart, denseChart);

  // Analytical C4 charts
  mountedDemoCharts.push(new Chart(document.getElementById('standalone-waterfall')!, {
    type: 'waterfall',
    xField: 'stage',
    yField: 'amount',
    totalField: 'isTotal',
    valueFormat: 'currency',
    data: [
      { stage: 'Gross ARR', amount: 820000 },
      { stage: 'Expansion', amount: 185000 },
      { stage: 'Discounts', amount: -92000 },
      { stage: 'Churn', amount: -64000 },
      { stage: 'Net ARR', amount: 0, isTotal: true },
    ],
  }));

  mountedDemoCharts.push(new Chart(document.getElementById('standalone-boxplot')!, {
    type: 'boxPlot',
    xField: 'service',
    yField: 'ms',
    data: [
      ...([18, 22, 24, 26, 29, 31, 35, 82].map((ms) => ({ service: 'API', ms }))),
      ...([32, 36, 40, 42, 46, 51, 54].map((ms) => ({ service: 'Query', ms }))),
      ...([12, 14, 15, 17, 19, 21, 58].map((ms) => ({ service: 'Cache', ms }))),
    ],
  }));

  mountedDemoCharts.push(new Chart(document.getElementById('standalone-heatmap')!, {
    type: 'heatmap',
    xField: 'day',
    yField: 'slot',
    valueField: 'sessions',
    data: [
      { day: 'Mon', slot: 'AM', sessions: 120 },
      { day: 'Tue', slot: 'AM', sessions: 185 },
      { day: 'Wed', slot: 'AM', sessions: 240 },
      { day: 'Thu', slot: 'AM', sessions: 210 },
      { day: 'Fri', slot: 'AM', sessions: 150 },
      { day: 'Mon', slot: 'PM', sessions: 190 },
      { day: 'Tue', slot: 'PM', sessions: 310 },
      { day: 'Wed', slot: 'PM', sessions: 295 },
      { day: 'Thu', slot: 'PM', sessions: 270 },
      { day: 'Fri', slot: 'PM', sessions: 165 },
      { day: 'Mon', slot: 'Eve', sessions: 60 },
      { day: 'Tue', slot: 'Eve', sessions: 88 },
      { day: 'Wed', slot: 'Eve', sessions: 95 },
      { day: 'Thu', slot: 'Eve', sessions: 72 },
      { day: 'Fri', slot: 'Eve', sessions: 45 },
    ],
  }));

  mountedDemoCharts.push(new Chart(document.getElementById('standalone-histogram')!, {
    type: 'histogram',
    yField: 'ms',
    bins: 8,
    data: [
      12, 15, 18, 21, 22, 24, 25, 25, 27, 29, 31, 32, 33, 34, 35, 36, 38, 40, 42, 44, 48, 52, 55,
      61, 68, 74, 85,
    ].map((ms) => ({ ms })),
  }));

  // Core charts (preserving existing IDs for Playwright suite)
  mountedDemoCharts.push(new Chart(document.getElementById('standalone-stacked')!, {
    type: 'stackedBar',
    xField: 'quarter',
    series: [
      { key: 'Platform', label: 'Platform' },
      { key: 'Analytics', label: 'Analytics' },
      { key: 'Services', label: 'Services' },
    ],
    valueFormat: 'currency',
    data: [
      { quarter: 'Q1', Platform: 152000, Analytics: 106000, Services: 41600 },
      { quarter: 'Q2', Platform: 224400, Analytics: 94700, Services: 88000 },
      { quarter: 'Q3', Platform: 268000, Analytics: 132000, Services: 74500 },
      { quarter: 'Q4', Platform: 315000, Analytics: 164000, Services: 92000 },
    ],
  }));

  mountedDemoCharts.push(new Chart(document.getElementById('standalone-horizontal')!, {
    type: 'horizontalBar',
    xField: 'rep',
    yField: 'revenue',
    valueFormat: 'currency',
    data: [
      { rep: 'A. Patel', revenue: 235800 },
      { rep: 'R. Alvarez', revenue: 191300 },
      { rep: 'J. Kim', revenue: 174500 },
      { rep: 'M. Chen', revenue: 138900 },
    ],
  }));

  const hStackedHost = document.getElementById('standalone-horizontal-stacked');
  if (hStackedHost) {
    const hModeSel = document.getElementById('horizontal-stacked-mode') as HTMLSelectElement | null;
    const hBadge = document.getElementById('horizontal-stacked-badge');
    const hStackedData = [
      { region: 'North America', platform: 210000, analytics: 145000, services: 82000 },
      { region: 'EMEA', platform: 165000, analytics: 118000, services: 64000 },
      { region: 'APAC', platform: 124000, analytics: 96000, services: 51000 },
      { region: 'LATAM', platform: 74000, analytics: 52000, services: 31000 },
    ];
    const buildHStackedOpts = (): ChartOptions => {
      const nextType = (hModeSel?.value === 'horizontalNormalizedStackedBar'
        ? 'horizontalNormalizedStackedBar'
        : 'horizontalStackedBar') as ChartType;
      return {
        type: nextType,
        xField: 'region',
        valueFormat: nextType === 'horizontalNormalizedStackedBar' ? 'number' : 'currency',
        showLegend: true,
        series: [
          { key: 'platform', label: 'Platform' },
          { key: 'analytics', label: 'Analytics' },
          { key: 'services', label: 'Services' },
        ],
        data: hStackedData,
      };
    };
    const hStackedChart = new Chart(hStackedHost, buildHStackedOpts());
    mountedDemoCharts.push(hStackedChart);
    hModeSel?.addEventListener('change', () => {
      const nextOpts = buildHStackedOpts();
      hStackedChart.update(nextOpts);
      if (hBadge) hBadge.textContent = nextOpts.type;
    });
  }

  const divergingHost = document.getElementById('standalone-diverging-bar');
  if (divergingHost) {
    const symChk = document.getElementById('diverging-symmetric') as HTMLInputElement | null;
    const divergingData = [
      { feature: 'Search Speed', detractors: 8, neutralNegative: 14, promoters: 46, strongPromoters: 32 },
      { feature: 'Export Quality', detractors: 5, neutralNegative: 11, promoters: 48, strongPromoters: 36 },
      { feature: 'Pivot Mode', detractors: 12, neutralNegative: 18, promoters: 42, strongPromoters: 28 },
      { feature: 'Onboarding', detractors: 15, neutralNegative: 22, promoters: 39, strongPromoters: 24 },
    ];
    const buildDivergingOpts = (): ChartOptions => ({
      type: 'divergingBar',
      xField: 'feature',
      showLegend: true,
      divergingBar: {
        leftSeries: ['detractors', 'neutralNegative'],
        rightSeries: ['promoters', 'strongPromoters'],
        symmetricAxis: symChk ? symChk.checked : true,
        showValueLabels: true,
      },
      series: [
        { key: 'detractors', label: 'Detractors', color: '#ef4444' },
        { key: 'neutralNegative', label: 'Mixed', color: '#f59e0b' },
        { key: 'promoters', label: 'Satisfied', color: '#38bdf8' },
        { key: 'strongPromoters', label: 'Advocates', color: '#10b981' },
      ],
      data: divergingData,
    });
    const divergingChart = new Chart(divergingHost, buildDivergingOpts());
    mountedDemoCharts.push(divergingChart);
    symChk?.addEventListener('change', () => divergingChart.update(buildDivergingOpts()));
  }

  mountedDemoCharts.push(new Chart(document.getElementById('standalone-scatter')!, {
    type: 'scatter',
    xField: 'units',
    yField: 'revenue',
    valueFormat: 'currency',
    showTrendline: true,
    data: salesRows,
  }));

  mountedDemoCharts.push(new Chart(document.getElementById('standalone-donut')!, {
    type: 'donut',
    xField: 'category',
    yField: 'revenue',
    valueFormat: 'currency',
    data: [
      { category: 'Platform', revenue: 410100 },
      { category: 'Analytics', revenue: 200800 },
      { category: 'Services', revenue: 129600 },
    ],
  }));

  const bubbleHost = document.getElementById('standalone-bubble');
  if (bubbleHost) {
    mountedDemoCharts.push(
      new Chart(bubbleHost, {
        type: 'bubble',
        xField: 'deals',
        yField: 'revenue',
        sizeField: 'teamSize',
        xAxis: { title: 'Closed Deals', type: 'linear' },
        yAxis: { title: 'ARR', valueFormat: 'currency' },
        data: [
          { segment: 'North', deals: 18, revenue: 310000, teamSize: 12 },
          { segment: 'South', deals: 11, revenue: 165000, teamSize: 6 },
          { segment: 'East', deals: 26, revenue: 485000, teamSize: 19 },
          { segment: 'West', deals: 15, revenue: 245000, teamSize: 9 },
          { segment: 'EMEA', deals: 22, revenue: 410000, teamSize: 15 },
        ],
      })
    );
  }

  const normHost = document.getElementById('standalone-normalized');
  if (normHost) {
    mountedDemoCharts.push(
      new Chart(normHost, {
        type: 'normalizedStackedBar',
        xField: 'quarter',
        yAxis: { title: 'Share (%)', valueFormat: 'percent' },
        series: [
          { key: 'expansion', label: 'Expansion', color: '#10b981' },
          { key: 'newBiz', label: 'New Business', color: '#2563eb' },
          { key: 'churn', label: 'Churn', color: '#ef4444' },
          { key: 'discounts', label: 'Discounts', color: '#f59e0b' },
        ],
        data: [
          { quarter: 'Q1', expansion: 120000, newBiz: 180000, churn: -45000, discounts: -25000 },
          { quarter: 'Q2', expansion: 145000, newBiz: 210000, churn: -38000, discounts: -30000 },
          { quarter: 'Q3', expansion: 170000, newBiz: 195000, churn: -62000, discounts: -18000 },
          { quarter: 'Q4', expansion: 205000, newBiz: 240000, churn: -51000, discounts: -29000 },
        ],
      })
    );
  }

  const stylingHost = document.getElementById('standalone-series-styling');
  if (stylingHost) {
    const labelModeSel = document.getElementById('series-styling-label-mode') as HTMLSelectElement | null;
    const labelPosSel = document.getElementById('series-styling-label-pos') as HTMLSelectElement | null;
    const markerSel = document.getElementById('series-styling-marker') as HTMLSelectElement | null;
    const curveSel = document.getElementById('series-styling-curve') as HTMLSelectElement | null;
    const statusBadge = document.getElementById('series-styling-export-status');

    const stylingData = [
      { month: 'Jan', actual: 182000, forecast: null, target: 175000 },
      { month: 'Feb', actual: 198000, forecast: null, target: 188000 },
      { month: 'Mar', actual: 215000, forecast: null, target: 202000 },
      { month: 'Apr', actual: 229000, forecast: null, target: 218000 },
      { month: 'May', actual: 241000, forecast: null, target: 232000 },
      { month: 'Jun', actual: 258000, forecast: null, target: 248000 },
      { month: 'Jul', actual: 264000, forecast: null, target: 262000 },
      { month: 'Aug', actual: 278000, forecast: 278000, target: 274000 },
      { month: 'Sep', actual: null, forecast: 291000, target: 286000 },
      { month: 'Oct', actual: null, forecast: 304000, target: 298000 },
      { month: 'Nov', actual: null, forecast: 312000, target: 309000 },
      { month: 'Dec', actual: null, forecast: 325000, target: 322000 },
    ];

    const buildStylingOptions = (): ChartOptions => {
      const mode = (labelModeSel?.value ?? 'last') as DataLabelMode;
      const position = (labelPosSel?.value ?? 'right') as DataLabelPosition;
      const forecastShape = (markerSel?.value ?? 'diamond') as SeriesMarkerShape;
      const curve = (curveSel?.value ?? 'linear') as SeriesCurveType;
      return {
        type: 'line',
        xField: 'month',
        curve,
        valueFormat: 'currency',
        yAxis: { title: 'ARR ($)', valueFormat: 'compact' },
        showLegend: true,
        sharedTooltip: true,
        crosshair: true,
        dataLabels: {
          show: mode,
          position,
          avoidOverlap: true,
          showSeriesName: mode === 'last' || mode === 'firstAndLast',
        },
        series: [
          {
            key: 'actual',
            label: 'Actuals',
            color: '#2563eb',
            lineStyle: 'solid',
            strokeWidth: 2.5,
            marker: { shape: 'circle', size: 4 },
          },
          {
            key: 'forecast',
            label: 'Forecast',
            color: '#0ea5e9',
            lineStyle: 'dashed',
            strokeWidth: 2.25,
            marker:
              forecastShape === 'none'
                ? 'none'
                : { shape: forecastShape, size: 4.5, hollow: true },
          },
          {
            key: 'target',
            label: 'Target Plan',
            color: '#f59e0b',
            lineStyle: 'dotted',
            strokeWidth: 2,
            marker: { shape: 'triangle', size: 3.5 },
          },
        ],
        data: stylingData,
      };
    };

    const stylingChart = new Chart(stylingHost, buildStylingOptions());
    mountedDemoCharts.push(stylingChart);

    const refreshStylingChart = () => {
      stylingChart.update(buildStylingOptions());
      if (statusBadge) {
        const count = stylingHost.querySelectorAll('[data-pc-data-label="true"]').length;
        statusBadge.textContent = `${count} visible label${count === 1 ? '' : 's'}`;
      }
    };

    labelModeSel?.addEventListener('change', refreshStylingChart);
    labelPosSel?.addEventListener('change', refreshStylingChart);
    markerSel?.addEventListener('change', refreshStylingChart);
    curveSel?.addEventListener('change', refreshStylingChart);

    document.getElementById('btn-export-styling-svg')?.addEventListener('click', () => {
      const ok = stylingChart.downloadSvg('actuals-vs-forecast.svg');
      if (statusBadge && ok) statusBadge.textContent = 'Exported SVG';
    });
    document.getElementById('btn-export-styling-png')?.addEventListener('click', async () => {
      const ok = await stylingChart.downloadPng('actuals-vs-forecast.png', 2);
      if (statusBadge && ok) statusBadge.textContent = 'Exported PNG';
    });
  }

  const multiplesHost = document.getElementById('standalone-small-multiples');
  if (multiplesHost) {
    const yScaleSel = document.getElementById('small-multiples-yscale') as HTMLSelectElement | null;
    const xScaleSel = document.getElementById('small-multiples-xscale') as HTMLSelectElement | null;
    const typeSel = document.getElementById('small-multiples-type') as HTMLSelectElement | null;
    const emptyCheck = document.getElementById('small-multiples-empty-panel') as HTMLInputElement | null;
    const multiplesStatus = document.getElementById('small-multiples-status');

    const regionalData = [
      { region: 'North America', month: 'Jan', revenue: 342000, target: 330000 },
      { region: 'North America', month: 'Feb', revenue: 378000, target: 355000 },
      { region: 'North America', month: 'Mar', revenue: 418000, target: 385000 },
      { region: 'North America', month: 'Apr', revenue: 446000, target: 415000 },
      { region: 'North America', month: 'May', revenue: 482000, target: 445000 },
      { region: 'North America', month: 'Jun', revenue: 518000, target: 475000 },
      { region: 'EMEA', month: 'Jan', revenue: 192000, target: 205000 },
      { region: 'EMEA', month: 'Feb', revenue: 214000, target: 220000 },
      { region: 'EMEA', month: 'Mar', revenue: 241000, target: 235000 },
      { region: 'EMEA', month: 'Apr', revenue: 258000, target: 250000 },
      { region: 'EMEA', month: 'May', revenue: 274000, target: 265000 },
      { region: 'EMEA', month: 'Jun', revenue: 295000, target: 280000 },
      { region: 'APAC', month: 'Jan', revenue: 86000, target: 92000 },
      { region: 'APAC', month: 'Feb', revenue: 102000, target: 105000 },
      { region: 'APAC', month: 'Mar', revenue: 121000, target: 118000 },
      { region: 'APAC', month: 'Apr', revenue: 138000, target: 130000 },
      { region: 'APAC', month: 'May', revenue: 151000, target: 145000 },
      { region: 'APAC', month: 'Jun', revenue: 164000, target: 158000 },
    ];

    let activeMonth: unknown = undefined;

    const buildMultiplesOptions = (): ChartOptions => {
      const yScale = (yScaleSel?.value as 'shared' | 'independent' | undefined) ?? 'shared';
      const xScale = (xScaleSel?.value as 'shared' | 'independent' | undefined) ?? 'shared';
      const chartType = (typeSel?.value as 'line' | 'area' | 'bar' | undefined) ?? 'line';
      const includeEmpty = emptyCheck?.checked ?? true;
      return {
        type: chartType,
        xField: 'month',
        valueFormat: 'currency',
        yAxis: { valueFormat: 'compact' },
        showLegend: true,
        crosshair: true,
        sharedTooltip: true,
        interactiveZoom: true,
        selectedCategory: activeMonth,
        facet: {
          field: 'region',
          values: includeEmpty
            ? ['North America', 'EMEA', 'APAC', 'LATAM']
            : ['North America', 'EMEA', 'APAC'],
          columns: 2,
          yScale,
          xScale,
          emptyMessage: 'No regional bookings yet',
        },
        series: [
          {
            key: 'revenue',
            label: 'Actual Revenue',
            color: '#2563eb',
            lineStyle: 'solid',
            strokeWidth: 2.25,
            marker: { shape: 'circle', size: 3.5 },
          },
          {
            key: 'target',
            label: 'Target Plan',
            color: '#0ea5e9',
            lineStyle: 'dashed',
            strokeWidth: 2,
            marker: { shape: 'diamond', size: 3.5, hollow: true },
          },
        ],
        data: regionalData,
        onSelect: (ev) => {
          activeMonth = activeMonth === ev.value ? undefined : ev.value;
          multiplesChart.update(buildMultiplesOptions());
          if (multiplesStatus) {
            multiplesStatus.textContent =
              activeMonth !== undefined
                ? `Selected ${String(activeMonth)} (${ev.facetValue ?? 'panel'})`
                : `${includeEmpty ? 4 : 3} panels (${yScale} Y)`;
          }
        },
      };
    };

    const multiplesChart = new Chart(multiplesHost, buildMultiplesOptions());
    mountedDemoCharts.push(multiplesChart);

    const refreshMultiples = () => {
      const yScale = yScaleSel?.value ?? 'shared';
      const includeEmpty = emptyCheck?.checked ?? true;
      multiplesChart.update(buildMultiplesOptions());
      if (multiplesStatus) {
        multiplesStatus.textContent = `${includeEmpty ? 4 : 3} panels (${yScale} Y)`;
      }
    };

    yScaleSel?.addEventListener('change', refreshMultiples);
    xScaleSel?.addEventListener('change', refreshMultiples);
    typeSel?.addEventListener('change', refreshMultiples);
    emptyCheck?.addEventListener('change', refreshMultiples);

    document.getElementById('btn-export-multiples-svg')?.addEventListener('click', () => {
      const ok = multiplesChart.downloadSvg('regional-small-multiples.svg');
      if (multiplesStatus && ok) multiplesStatus.textContent = 'Exported SVG';
    });
    document.getElementById('btn-export-multiples-png')?.addEventListener('click', async () => {
      const ok = await multiplesChart.downloadPng('regional-small-multiples.png', 2);
      if (multiplesStatus && ok) multiplesStatus.textContent = 'Exported PNG';
    });
  }

  const intervalsHost = document.getElementById('standalone-intervals');
  if (intervalsHost) {
    const styleSel = document.getElementById('intervals-forecast-style') as HTMLSelectElement | null;
    const missingCheck = document.getElementById('intervals-missing-bounds') as HTMLInputElement | null;
    const fixedBandCheck = document.getElementById('intervals-fixed-annotation') as HTMLInputElement | null;
    const intervalsStatus = document.getElementById('intervals-status');

    const baseIntervalRows = [
      { month: 'Jan', measured: 185000, measuredLow: 173000, measuredHigh: 197000, forecast: null, forecastLow: null, forecastHigh: null },
      { month: 'Feb', measured: 198000, measuredLow: 185000, measuredHigh: 211000, forecast: null, forecastLow: null, forecastHigh: null },
      { month: 'Mar', measured: 212000, measuredLow: 199000, measuredHigh: 225000, forecast: null, forecastLow: null, forecastHigh: null },
      { month: 'Apr', measured: 221000, measuredLow: 207000, measuredHigh: 235000, forecast: null, forecastLow: null, forecastHigh: null },
      { month: 'May', measured: 236000, measuredLow: 222000, measuredHigh: 250000, forecast: null, forecastLow: null, forecastHigh: null },
      { month: 'Jun', measured: 248000, measuredLow: 233000, measuredHigh: 263000, forecast: null, forecastLow: null, forecastHigh: null },
      { month: 'Jul', measured: 256000, measuredLow: 241000, measuredHigh: 271000, forecast: 256000, forecastLow: 247000, forecastHigh: 265000 },
      { month: 'Aug', measured: null, measuredLow: null, measuredHigh: null, forecast: 268000, forecastLow: 252000, forecastHigh: 284000 },
      { month: 'Sep', measured: null, measuredLow: null, measuredHigh: null, forecast: 281000, forecastLow: 258000, forecastHigh: 304000 },
      { month: 'Oct', measured: null, measuredLow: null, measuredHigh: null, forecast: 294000, forecastLow: 264000, forecastHigh: 324000 },
      { month: 'Nov', measured: null, measuredLow: null, measuredHigh: null, forecast: 308000, forecastLow: 270000, forecastHigh: 346000 },
      { month: 'Dec', measured: null, measuredLow: null, measuredHigh: null, forecast: 322000, forecastLow: 276000, forecastHigh: 368000 },
    ];

    const buildIntervalsOptions = (): ChartOptions => {
      const forecastStyle = (styleSel?.value as 'band' | 'both' | 'errorBar' | undefined) ?? 'band';
      const omitMissing = missingCheck?.checked ?? true;
      const showFixedBand = fixedBandCheck?.checked ?? true;
      const rows = baseIntervalRows.map((row) => {
        if (!omitMissing) return row;
        if (row.month === 'Apr') {
          return { ...row, measuredLow: null, measuredHigh: null };
        }
        if (row.month === 'Oct') {
          return { ...row, forecastLow: null, forecastHigh: null };
        }
        return row;
      });
      return {
        type: 'combo',
        xField: 'month',
        valueFormat: 'currency',
        yAxis: { title: 'Revenue ($)', valueFormat: 'compact' },
        showLegend: true,
        crosshair: true,
        sharedTooltip: true,
        annotations: showFixedBand
          ? [
              {
                id: 'target-zone',
                type: 'band',
                axis: 'y',
                from: 210000,
                to: 260000,
                label: 'Fixed Target Zone (Annotation)',
                color: '#10b981',
                opacity: 0.1,
              },
            ]
          : undefined,
        series: [
          {
            key: 'measured',
            label: 'Measured (+/- 1 SD)',
            type: 'bar',
            color: '#2563eb',
            interval: {
              lowerField: 'measuredLow',
              upperField: 'measuredHigh',
              style: 'errorBar',
              color: 'var(--pd-text, #0f172a)',
              strokeWidth: 1.75,
              capWidth: 10,
              label: '+/- 1 SD',
            },
          },
          {
            key: 'forecast',
            label: 'Forecast (90% CI)',
            type: 'line',
            color: '#0ea5e9',
            lineStyle: 'dashed',
            strokeWidth: 2.25,
            marker: { shape: 'diamond', size: 4, hollow: true },
            interval: {
              lowerField: 'forecastLow',
              upperField: 'forecastHigh',
              style: forecastStyle,
              opacity: 0.2,
              connectNulls: false,
              label: '90% CI',
            },
          },
        ],
        data: rows,
        onSelect: (ev) => {
          if (intervalsStatus) {
            intervalsStatus.textContent = `Selected ${String(ev.value)}`;
          }
        },
      };
    };

    const intervalsChart = new Chart(intervalsHost, buildIntervalsOptions());
    mountedDemoCharts.push(intervalsChart);

    const refreshIntervals = () => {
      intervalsChart.update(buildIntervalsOptions());
      if (intervalsStatus) {
        const omitMissing = missingCheck?.checked ?? true;
        intervalsStatus.textContent = omitMissing ? 'Missing bounds omitted' : 'Complete bounds';
      }
    };

    styleSel?.addEventListener('change', refreshIntervals);
    missingCheck?.addEventListener('change', refreshIntervals);
    fixedBandCheck?.addEventListener('change', refreshIntervals);

    document.getElementById('btn-export-intervals-svg')?.addEventListener('click', () => {
      const ok = intervalsChart.downloadSvg('forecast-intervals.svg');
      if (intervalsStatus && ok) intervalsStatus.textContent = 'Exported SVG';
    });
    document.getElementById('btn-export-intervals-png')?.addEventListener('click', async () => {
      const ok = await intervalsChart.downloadPng('forecast-intervals.png', 2);
      if (intervalsStatus && ok) intervalsStatus.textContent = 'Exported PNG';
    });
  }

  const pointSelHost = document.getElementById('standalone-point-selection');
  if (pointSelHost) {
    const modeSel = document.getElementById('point-selection-mode') as HTMLSelectElement | null;
    const sampleBtn = document.getElementById('btn-point-selection-sample');
    const clearBtn = document.getElementById('btn-point-selection-clear');
    const statusBadge = document.getElementById('point-selection-status');
    const recordsPanel = document.getElementById('point-selection-records');

    const dealPoints = [
      // Cluster A: Fast velocity small-mid deals
      { id: 'DL-101', account: 'Northstar Ops', cycleDays: 14, dealValue: 28000, segment: 'SMB' },
      { id: 'DL-102', account: 'Harbor Health', cycleDays: 18, dealValue: 34000, segment: 'SMB' },
      { id: 'DL-103', account: 'Civic Labs', cycleDays: 21, dealValue: 31000, segment: 'SMB' },
      { id: 'DL-104', account: 'Kestrel Retail', cycleDays: 16, dealValue: 41000, segment: 'SMB' },
      { id: 'DL-105', account: 'Ridgeway Freight', cycleDays: 24, dealValue: 38000, segment: 'SMB' },
      { id: 'DL-106', account: 'Clearwater Media', cycleDays: 19, dealValue: 46000, segment: 'SMB' },
      // Cluster B: Mid-market core
      { id: 'DL-201', account: 'Summit Financial', cycleDays: 42, dealValue: 84000, segment: 'Mid-Market' },
      { id: 'DL-202', account: 'Beacon Cloud', cycleDays: 48, dealValue: 96000, segment: 'Mid-Market' },
      { id: 'DL-203', account: 'Redwood Bio', cycleDays: 51, dealValue: 88000, segment: 'Mid-Market' },
      { id: 'DL-204', account: 'Solstice Energy', cycleDays: 45, dealValue: 105000, segment: 'Mid-Market' },
      { id: 'DL-205', account: 'Veridian Transit', cycleDays: 54, dealValue: 112000, segment: 'Mid-Market' },
      { id: 'DL-206', account: 'Meridian Foods', cycleDays: 39, dealValue: 92000, segment: 'Mid-Market' },
      // Cluster C: Enterprise
      { id: 'DL-301', account: 'Apex Aerospace', cycleDays: 78, dealValue: 168000, segment: 'Enterprise' },
      { id: 'DL-302', account: 'Pacific Telecom', cycleDays: 84, dealValue: 182000, segment: 'Enterprise' },
      { id: 'DL-303', account: 'Vanguard Logistics', cycleDays: 89, dealValue: 174000, segment: 'Enterprise' },
      { id: 'DL-304', account: 'Helios Bank', cycleDays: 92, dealValue: 195000, segment: 'Enterprise' },
      { id: 'DL-305', account: 'Aurora Grid', cycleDays: 81, dealValue: 160000, segment: 'Enterprise' },
      // Outliers (fast high-value & slow low-value)
      { id: 'DL-901', account: 'Orion Defense (Outlier)', cycleDays: 22, dealValue: 188000, segment: 'Strategic' },
      { id: 'DL-902', account: 'Atlas Mining (Outlier)', cycleDays: 95, dealValue: 48000, segment: 'Enterprise' },
    ];

    const renderSelectedRecords = (
      records: Array<Record<string, unknown>>,
      source: string
    ) => {
      if (statusBadge) {
        statusBadge.textContent = `${records.length} ${records.length === 1 ? 'point' : 'points'} selected${source && records.length > 0 ? ` (${source})` : ''}`;
      }
      if (!recordsPanel) return;
      recordsPanel.innerHTML = '';
      if (records.length === 0) {
        const empty = document.createElement('span');
        empty.style.color = 'var(--text-muted)';
        empty.textContent =
          'No points selected. Drag a lasso around a cluster, Ctrl/Cmd+Click separate points, or press ArrowRight + Space on focused points.';
        recordsPanel.appendChild(empty);
        return;
      }
      const totalValue = records.reduce((sum, r) => sum + Number(r.dealValue || 0), 0);
      const avgCycle = Math.round(
        records.reduce((sum, r) => sum + Number(r.cycleDays || 0), 0) / records.length
      );
      const summary = document.createElement('div');
      summary.style.fontWeight = '600';
      summary.style.marginBottom = '6px';
      summary.textContent = `Inspected ${records.length} record${records.length === 1 ? '' : 's'} | Total Value: $${totalValue.toLocaleString()} | Avg Cycle: ${avgCycle} days`;
      recordsPanel.appendChild(summary);

      const chips = document.createElement('div');
      chips.style.display = 'flex';
      chips.style.flexWrap = 'wrap';
      chips.style.gap = '6px';
      for (const r of records) {
        const chip = document.createElement('span');
        chip.setAttribute('data-selected-record-id', String(r.id));
        chip.style.padding = '3px 8px';
        chip.style.borderRadius = '999px';
        chip.style.border = '1px solid var(--pd-border, #cbd5e1)';
        chip.style.fontSize = '11px';
        chip.textContent = `${String(r.id)}: ${String(r.account)} ($${Number(r.dealValue).toLocaleString()}, ${String(r.cycleDays)}d)`;
        chips.appendChild(chip);
      }
      recordsPanel.appendChild(chips);
    };

    const buildPointSelOptions = (): ChartOptions => {
      const mode = (modeSel?.value as 'both' | 'lasso' | 'click' | undefined) ?? 'both';
      return {
        type: 'scatter',
        xField: 'cycleDays',
        yField: 'dealValue',
        valueFormat: 'currency',
        showTrendline: true,
        pointSelection: { enabled: true, mode, keyField: 'id' },
        series: [{ key: 'dealValue', label: 'Deal Value', marker: { shape: 'circle', size: 6 } }],
        data: dealPoints,
        onPointSelectionChange: (selection) => {
          renderSelectedRecords(selection.data, selection.source);
        },
      };
    };

    const pointSelChart = new Chart(pointSelHost, buildPointSelOptions());
    mountedDemoCharts.push(pointSelChart);
    renderSelectedRecords([], 'clear');

    modeSel?.addEventListener('change', () => {
      pointSelChart.update(buildPointSelOptions());
    });
    sampleBtn?.addEventListener('click', () => {
      pointSelChart.setSelectedPointKeys(['DL-901', 'DL-902']);
    });
    clearBtn?.addEventListener('click', () => {
      pointSelChart.clearSelection();
    });
  }

  const incrementalHost = document.getElementById('standalone-incremental');
  if (incrementalHost) {
    const policySel = document.getElementById('inc-viewport-policy') as HTMLSelectElement | null;
    const appendBtn = document.getElementById('btn-inc-append');
    const patchBtn = document.getElementById('btn-inc-patch');
    const streamBtn = document.getElementById('btn-inc-stream');
    const zoomBtn = document.getElementById('btn-inc-zoom');
    const resetZoomBtn = document.getElementById('btn-inc-reset-zoom');
    const benchBtn = document.getElementById('btn-inc-bench');
    const incStatusBadge = document.getElementById('incremental-status');
    const benchOutputEl = document.getElementById('incremental-bench-output');

    const MAX_POINTS = 150;
    const baseTime = Date.UTC(2026, 11, 7, 12, 0, 0);
    let seq = 0;

    const makeTelemetryRow = (index: number) => ({
      id: `tick-${index}`,
      ts: new Date(baseTime + index * 5000).toISOString(),
      latencyMs: Math.round(42 + Math.sin(index * 0.28) * 14 + (index % 7) * 2),
      p95Ms: Math.round(68 + Math.cos(index * 0.22) * 16 + (index % 5) * 3),
    });

    const initialTelemetry = Array.from({ length: MAX_POINTS }, (_, idx) => {
      seq = idx + 1;
      return makeTelemetryRow(seq);
    });

    const buildIncOptions = (data: Record<string, unknown>[]): ChartOptions => ({
      type: 'line',
      xField: 'ts',
      xAxis: { type: 'time', ticks: 6 },
      yAxis: { title: 'Latency (ms)', min: 0, max: 120 },
      interactiveZoom: true,
      crosshair: true,
      sharedTooltip: true,
      showLegend: true,
      streaming: {
        maxPoints: MAX_POINTS,
        viewportPolicy: (policySel?.value as 'follow' | 'freeze' | undefined) ?? 'follow',
        keyField: 'id',
      },
      series: [
        { key: 'latencyMs', label: 'Median (ms)', color: '#2563eb', strokeWidth: 2, marker: 'none' },
        {
          key: 'p95Ms',
          label: 'P95 (ms)',
          color: '#f59e0b',
          lineStyle: 'dashed',
          strokeWidth: 2,
          marker: 'none',
        },
      ],
      data,
    });

    const incChart = new Chart(incrementalHost, buildIncOptions(initialTelemetry));
    mountedDemoCharts.push(incChart);

    const updateIncBadge = (label: string, mode?: string) => {
      if (!incStatusBadge) return;
      const vp = incChart.getState().viewport;
      const zoomTag = vp.start > 0.001 || vp.end < 0.999 ? ` | zoom ${Math.round(vp.start * 100)}-${Math.round(vp.end * 100)}%` : '';
      incStatusBadge.textContent = `${incChart.getData().length} pts | ${label}${mode ? ` (${mode})` : ''}${zoomTag}`;
    };

    appendBtn?.addEventListener('click', () => {
      seq += 1;
      const next = makeTelemetryRow(seq);
      const policy = (policySel?.value as 'follow' | 'freeze' | undefined) ?? 'follow';
      const res = incChart.appendPoints(next, { viewportPolicy: policy });
      updateIncBadge(`#${seq}: ${next.latencyMs}ms`, res.mode);
    });

    patchBtn?.addEventListener('click', () => {
      const current = incChart.getData();
      const latest = current[current.length - 1];
      if (!latest) return;
      const correctedMedian = Math.min(115, Number(latest.latencyMs) + 12);
      const correctedP95 = Math.min(118, Number(latest.p95Ms) + 16);
      const res = incChart.patchLatestPoint(
        { latencyMs: correctedMedian, p95Ms: correctedP95 },
        { matchX: latest.ts }
      );
      updateIncBadge(`corrected -> ${correctedMedian}ms`, res.mode);
    });

    policySel?.addEventListener('change', () => {
      const dataCopy = incChart.getData().slice();
      incChart.update(buildIncOptions(dataCopy));
      updateIncBadge(`policy: ${policySel.value}`);
    });

    zoomBtn?.addEventListener('click', () => {
      incChart.setViewport({ start: 0.6, end: 1 });
      updateIncBadge('zoomed tail');
    });

    resetZoomBtn?.addEventListener('click', () => {
      incChart.resetZoom();
      updateIncBadge('full window');
    });

    let streamTimer: ReturnType<typeof setInterval> | null = null;
    streamBtn?.addEventListener('click', () => {
      if (streamTimer) {
        clearInterval(streamTimer);
        streamTimer = null;
        streamBtn.textContent = 'Start Stream';
        updateIncBadge('paused');
        return;
      }
      streamBtn.textContent = 'Pause Stream';
      streamTimer = setInterval(() => {
        if (!incrementalHost.isConnected) {
          if (streamTimer) clearInterval(streamTimer);
          streamTimer = null;
          return;
        }
        seq += 1;
        const policy = (policySel?.value as 'follow' | 'freeze' | undefined) ?? 'follow';
        const res = incChart.appendPoints(makeTelemetryRow(seq), { viewportPolicy: policy });
        updateIncBadge(`#${seq}`, res.mode);
      }, 450);
    });

    benchBtn?.addEventListener('click', () => {
      const benchSize = 300;
      const opsCount = 120;
      const baseData = Array.from({ length: benchSize }, (_, idx) => makeTelemetryRow(idx + 1));
      const benchOpts: ChartOptions = {
        type: 'line',
        xField: 'ts',
        xAxis: { type: 'time', ticks: 5 },
        yAxis: { min: 0, max: 120 },
        streaming: { maxPoints: benchSize, viewportPolicy: 'follow', keyField: 'id' },
        series: [
          { key: 'latencyMs', label: 'Median', color: '#2563eb', marker: 'none' },
          { key: 'p95Ms', label: 'P95', color: '#f59e0b', marker: 'none' },
        ],
        data: baseData.slice(),
      };

      const offscreenA = document.createElement('div');
      offscreenA.style.cssText = 'position:fixed;left:-9999px;width:640px;height:280px;';
      const offscreenB = document.createElement('div');
      offscreenB.style.cssText = 'position:fixed;left:-9999px;width:640px;height:280px;';
      document.body.append(offscreenA, offscreenB);

      try {
        const fastChart = new Chart(offscreenA, { ...benchOpts, data: baseData.slice() });
        const fullChart = new Chart(offscreenB, { ...benchOpts, data: baseData.slice() });

        const tFast0 = performance.now();
        let fastHits = 0;
        for (let i = 0; i < opsCount; i++) {
          const sample = makeTelemetryRow(benchSize + i + 1);
          const a = fastChart.appendPoints(sample);
          const p = fastChart.patchLatestPoint({ latencyMs: Number(sample.latencyMs) + 4 });
          if (a.mode === 'incremental') fastHits += 1;
          if (p.mode === 'incremental') fastHits += 1;
        }
        const fastMs = Math.max(0.1, performance.now() - tFast0);

        let fullData = baseData.slice();
        const tFull0 = performance.now();
        for (let i = 0; i < opsCount; i++) {
          const sample = makeTelemetryRow(benchSize + i + 1);
          fullData = fullData.slice(1).concat(sample);
          fullChart.update({ ...benchOpts, data: fullData });
          const corrected = { ...fullData[fullData.length - 1]!, latencyMs: Number(sample.latencyMs) + 4 };
          fullData = fullData.slice(0, -1).concat(corrected);
          fullChart.update({ ...benchOpts, data: fullData });
        }
        const fullMs = Math.max(0.1, performance.now() - tFull0);

        const speedup = (fullMs / fastMs).toFixed(1);
        if (benchOutputEl) {
          benchOutputEl.textContent = `Workload bounded-telemetry-300x120 (240 ops): incremental ${fastMs.toFixed(1)} ms (${fastHits}/240 fast-path) vs full update() ${fullMs.toFixed(1)} ms (${speedup}x speedup).`;
        }
        updateIncBadge(`benchmark ${speedup}x`, 'incremental');
        fastChart.destroy();
        fullChart.destroy();
      } finally {
        offscreenA.remove();
        offscreenB.remove();
      }
    });
  }

  const funnelHost = document.getElementById('standalone-funnel');
  if (funnelHost) {
    const includeZeroChk = document.getElementById('funnel-include-zero') as HTMLInputElement | null;
    const connectorsChk = document.getElementById('funnel-show-connectors') as HTMLInputElement | null;
    const funnelStatus = document.getElementById('funnel-status');
    const funnelRecordsPanel = document.getElementById('funnel-records-panel');

    const baseFunnelData = [
      {
        stage: 'Signup',
        users: 1200,
        accounts: [
          { account: 'Northstar Ops', plan: 'Growth', source: 'Organic' },
          { account: 'Harbor Health', plan: 'Enterprise', source: 'Partner' },
          { account: 'Kestrel Retail', plan: 'Starter', source: 'Ads' },
        ],
      },
      {
        stage: 'Verified',
        users: 936,
        accounts: [
          { account: 'Northstar Ops', plan: 'Growth', source: 'Organic' },
          { account: 'Harbor Health', plan: 'Enterprise', source: 'Partner' },
        ],
      },
      {
        stage: 'Trial',
        users: 468,
        accounts: [
          { account: 'Northstar Ops', plan: 'Growth', source: 'Organic' },
          { account: 'Beacon Cloud', plan: 'Pro', source: 'Referral' },
        ],
      },
      {
        stage: 'Checkout',
        users: 210,
        accounts: [
          { account: 'Harbor Health', plan: 'Enterprise', source: 'Partner' },
          { account: 'Solstice Energy', plan: 'Pro', source: 'Organic' },
        ],
      },
      {
        stage: 'Payment',
        users: 156,
        accounts: [
          { account: 'Harbor Health', plan: 'Enterprise', source: 'Partner' },
        ],
      },
    ];

    const renderFunnelRecords = (
      stageName: string | null,
      records: Array<Record<string, unknown>>,
      datum?: Record<string, unknown>
    ) => {
      if (!funnelRecordsPanel) return;
      funnelRecordsPanel.innerHTML = '';
      if (!stageName) {
        const hint = document.createElement('span');
        hint.style.color = 'var(--text-muted)';
        hint.textContent =
          'Select any stage bar (click or Tab + Enter) to inspect its conversion summary and contributing accounts.';
        funnelRecordsPanel.appendChild(hint);
        return;
      }

      const countVal = Number(datum?.users ?? records.length);
      const header = document.createElement('div');
      header.style.fontWeight = '600';
      header.style.marginBottom = '6px';
      header.textContent = `Stage "${stageName}": ${countVal.toLocaleString()} accounts (${records.length} sampled records shown)`;
      funnelRecordsPanel.appendChild(header);

      if (records.length === 0) {
        const empty = document.createElement('div');
        empty.style.color = 'var(--text-muted)';
        empty.textContent = 'No contributing records at this stage (0 count handled safely without dividing by zero).';
        funnelRecordsPanel.appendChild(empty);
        return;
      }

      const chips = document.createElement('div');
      chips.style.display = 'flex';
      chips.style.flexWrap = 'wrap';
      chips.style.gap = '6px';
      for (const r of records) {
        const chip = document.createElement('span');
        chip.setAttribute('data-funnel-record', String(r.account ?? 'record'));
        chip.style.padding = '3px 8px';
        chip.style.borderRadius = '999px';
        chip.style.border = '1px solid var(--pd-border, #cbd5e1)';
        chip.style.fontSize = '11px';
        chip.textContent = `${String(r.account ?? '')} | ${String(r.plan ?? '')} (${String(r.source ?? '')})`;
        chips.appendChild(chip);
      }
      funnelRecordsPanel.appendChild(chips);
    };

    const buildFunnelOptions = (): ChartOptions => {
      const includeZero = includeZeroChk?.checked ?? false;
      const showConnectors = connectorsChk?.checked ?? true;
      const stageOrder = includeZero
        ? ['Signup', 'Verified', 'Security Review', 'Trial', 'Checkout', 'Payment']
        : ['Signup', 'Verified', 'Trial', 'Checkout', 'Payment'];
      const data = includeZero
        ? [
            ...baseFunnelData.slice(0, 2),
            { stage: 'Security Review', users: 0, accounts: [] },
            ...baseFunnelData.slice(2),
          ]
        : baseFunnelData;

      return {
        type: 'funnel',
        xField: 'stage',
        yField: 'users',
        funnel: {
          stageOrder,
          recordsField: 'accounts',
          showConnectors,
          showConversion: true,
          showOverallConversion: true,
        },
        data,
        onSelect: (ev) => {
          const stageName = String(ev.value);
          funnelChart.setSelectedCategory(stageName);
          const recs = ev.records ?? [];
          if (funnelStatus) {
            funnelStatus.textContent = `${stageName}: ${Number(ev.datum.users ?? 0).toLocaleString()} (${recs.length} records)`;
          }
          renderFunnelRecords(stageName, recs, ev.datum);
        },
      };
    };

    const funnelChart = new Chart(funnelHost, buildFunnelOptions());
    mountedDemoCharts.push(funnelChart);
    renderFunnelRecords(null, []);

    const refreshFunnel = () => {
      funnelChart.update(buildFunnelOptions());
      const includeZero = includeZeroChk?.checked ?? false;
      if (funnelStatus) {
        funnelStatus.textContent = includeZero ? '6 stages (with 0-count stage)' : '5 stages';
      }
      renderFunnelRecords(null, []);
    };

    includeZeroChk?.addEventListener('change', refreshFunnel);
    connectorsChk?.addEventListener('change', refreshFunnel);

    document.getElementById('btn-export-funnel-svg')?.addEventListener('click', () => {
      const ok = funnelChart.downloadSvg('conversion-funnel.svg');
      if (funnelStatus && ok) funnelStatus.textContent = 'Exported SVG';
    });
    document.getElementById('btn-export-funnel-png')?.addEventListener('click', async () => {
      const ok = await funnelChart.downloadPng('conversion-funnel.png', 2);
      if (funnelStatus && ok) funnelStatus.textContent = 'Exported PNG';
    });
  }

  const treemapHost = document.getElementById('standalone-treemap');
  if (treemapHost) {
    const scaleSel = document.getElementById('treemap-color-scale') as HTMLSelectElement | null;
    const headersChk = document.getElementById('treemap-show-headers') as HTMLInputElement | null;
    const treemapStatus = document.getElementById('treemap-status');
    const inspectorPanel = document.getElementById('treemap-inspector-panel');

    const portfolioRows = [
      { category: 'Cloud Platform', product: 'Compute Core', revenue: 420000, margin: 0.62 },
      { category: 'Cloud Platform', product: 'Managed DB', revenue: 280000, margin: 0.54 },
      { category: 'Cloud Platform', product: 'Object Storage', revenue: 150000, margin: 0.48 },
      { category: 'Hardware', product: 'Edge Appliance', revenue: 210000, margin: 0.28 },
      { category: 'Hardware', product: 'Gateway Kit', revenue: 90000, margin: 0.14 },
      { category: 'Services', product: 'Implementation', revenue: 180000, margin: 0.18 },
      { category: 'Services', product: 'Premium Support', revenue: 120000, margin: 0.42 },
    ];

    const categoryTotals = new Map<string, number>();
    for (const row of portfolioRows) {
      categoryTotals.set(row.category, (categoryTotals.get(row.category) ?? 0) + row.revenue);
    }

    const renderTreemapInspector = (datum?: Record<string, unknown>) => {
      if (!inspectorPanel) return;
      inspectorPanel.innerHTML = '';
      if (!datum) {
        const hint = document.createElement('span');
        hint.style.color = 'var(--text-muted)';
        hint.textContent =
          'Click any tile (or Tab + Enter) to inspect product revenue, margin, and parent category reconciliation.';
        inspectorPanel.appendChild(hint);
        return;
      }
      const cat = String(datum.category ?? '');
      const prod = String(datum.product ?? '');
      const rev = Number(datum.revenue ?? 0);
      const margin = Number(datum.margin ?? 0);
      const catTotal = categoryTotals.get(cat) ?? rev;
      const summary = document.createElement('div');
      summary.style.fontWeight = '600';
      summary.textContent = `${cat} > ${prod} | Revenue: $${rev.toLocaleString()} (${((rev / catTotal) * 100).toFixed(1)}% of ${cat} total $${catTotal.toLocaleString()}) | Margin: ${(margin * 100).toFixed(1)}%`;
      inspectorPanel.appendChild(summary);
    };

    const buildTreemapOptions = (): ChartOptions => {
      const mode = scaleSel?.value ?? 'diverging';
      const showHeaders = headersChk?.checked ?? true;
      return {
        type: 'treemap',
        valueFormat: 'currency',
        treemap: {
          hierarchyFields: ['category', 'product'],
          sizeField: 'revenue',
          colorField: mode === 'category' ? undefined : 'margin',
          colorFormat: 'percent',
          colorScale: mode === 'sequential' ? 'sequential' : 'diverging',
          showGroupHeaders: showHeaders,
          showColorLegend: mode !== 'category',
        },
        data: portfolioRows,
        onSelect: (ev) => {
          treemapChart.setSelectedCategory(ev.value);
          if (treemapStatus) {
            treemapStatus.textContent = `${String(ev.value)} ($${Number(ev.datum.revenue ?? 0).toLocaleString()})`;
          }
          renderTreemapInspector(ev.datum);
        },
      };
    };

    const treemapChart = new Chart(treemapHost, buildTreemapOptions());
    mountedDemoCharts.push(treemapChart);
    renderTreemapInspector();

    const refreshTreemap = () => {
      treemapChart.update(buildTreemapOptions());
      if (treemapStatus) {
        treemapStatus.textContent = `3 categories | $1.45M (${scaleSel?.value ?? 'diverging'})`;
      }
    };

    scaleSel?.addEventListener('change', refreshTreemap);
    headersChk?.addEventListener('change', refreshTreemap);

    document.getElementById('btn-export-treemap-svg')?.addEventListener('click', () => {
      const ok = treemapChart.downloadSvg('portfolio-treemap.svg');
      if (treemapStatus && ok) treemapStatus.textContent = 'Exported SVG';
    });
    document.getElementById('btn-export-treemap-png')?.addEventListener('click', async () => {
      const ok = await treemapChart.downloadPng('portfolio-treemap.png', 2);
      if (treemapStatus && ok) treemapStatus.textContent = 'Exported PNG';
    });
  }

  const stackedAreaHost = document.getElementById('standalone-stacked-area');
  if (stackedAreaHost) {
    const modeSel = document.getElementById('stacked-area-mode') as HTMLSelectElement | null;
    const zeroMonthChk = document.getElementById('stacked-area-zero-month') as HTMLInputElement | null;
    const statusBadge = document.getElementById('stacked-area-status');
    const summaryPanel = document.getElementById('stacked-area-summary');

    const makeStackedAreaData = (includeZeroMonth: boolean) => [
      { month: 'Jan', platform: 120000, analytics: 60000, services: 20000 },
      { month: 'Feb', platform: 135000, analytics: 75000, services: 40000 },
      { month: 'Mar', platform: 150000, analytics: 90000, services: 60000 },
      includeZeroMonth
        ? { month: 'Apr', platform: 0, analytics: 0, services: 0 }
        : { month: 'Apr', platform: 145000, analytics: 95000, services: 50000 },
      { month: 'May', platform: 165000, analytics: 105000, services: 60000 },
      { month: 'Jun', platform: 180000, analytics: 120000, services: 75000 },
      { month: 'Jul', platform: 195000, analytics: 135000, services: 70000 },
    ];

    const seriesDefs = [
      { key: 'platform', label: 'Platform', color: '#2563eb' },
      { key: 'analytics', label: 'Analytics', color: '#0ea5e9' },
      { key: 'services', label: 'Services', color: '#10b981' },
    ];

    const renderMonthSummary = (monthLabel: string | null) => {
      if (!summaryPanel) return;
      summaryPanel.innerHTML = '';
      const rows = makeStackedAreaData(zeroMonthChk?.checked ?? true);
      if (!monthLabel) {
        const hint = document.createElement('span');
        hint.style.color = 'var(--text-muted)';
        hint.textContent =
          'Click or Tab + Enter any month point (or toggle legend series) to inspect product shares and monthly total reconciliation.';
        summaryPanel.appendChild(hint);
        return;
      }
      const row = rows.find((r) => r.month === monthLabel);
      if (!row) return;
      const total = row.platform + row.analytics + row.services;
      const mode = modeSel?.value ?? 'normalizedStackedArea';
      const detail = document.createElement('div');
      detail.style.fontWeight = '600';
      if (total === 0) {
        detail.textContent = `${row.month}: Month Total $0 | Platform 0% ($0), Analytics 0% ($0), Services 0% ($0) (Zero-total month handled cleanly at baseline 0%).`;
      } else {
        const pShare = ((row.platform / total) * 100).toFixed(1);
        const aShare = ((row.analytics / total) * 100).toFixed(1);
        const sShare = ((row.services / total) * 100).toFixed(1);
        detail.textContent = `${row.month} (${mode === 'normalizedStackedArea' ? '100% share' : 'absolute'}): Month Total $${total.toLocaleString()} | Platform $${row.platform.toLocaleString()} (${pShare}%), Analytics $${row.analytics.toLocaleString()} (${aShare}%), Services $${row.services.toLocaleString()} (${sShare}%).`;
      }
      summaryPanel.appendChild(detail);
    };

    const buildStackedAreaOptions = (): ChartOptions => {
      const mode = (modeSel?.value as 'stackedArea' | 'normalizedStackedArea' | undefined) ?? 'normalizedStackedArea';
      const includeZero = zeroMonthChk?.checked ?? true;
      return {
        type: mode,
        xField: 'month',
        valueFormat: 'currency',
        yAxis: { title: mode === 'normalizedStackedArea' ? 'Revenue Share (%)' : 'Monthly Revenue ($)' },
        showLegend: true,
        crosshair: true,
        sharedTooltip: true,
        series: seriesDefs,
        data: makeStackedAreaData(includeZero),
        onSelect: (ev) => {
          const m = String(ev.value);
          stackedAreaChart.setSelectedCategory(m);
          renderMonthSummary(m);
        },
      };
    };

    const stackedAreaChart = new Chart(stackedAreaHost, buildStackedAreaOptions());
    mountedDemoCharts.push(stackedAreaChart);
    renderMonthSummary(null);

    const refreshStackedArea = () => {
      stackedAreaChart.update(buildStackedAreaOptions());
      const mode = modeSel?.value ?? 'normalizedStackedArea';
      if (statusBadge) {
        statusBadge.textContent = `${mode === 'normalizedStackedArea' ? '100% share' : 'Absolute'} | 7 months`;
      }
      renderMonthSummary(null);
    };

    modeSel?.addEventListener('change', refreshStackedArea);
    zeroMonthChk?.addEventListener('change', refreshStackedArea);

    document.getElementById('btn-export-stacked-area-svg')?.addEventListener('click', () => {
      const ok = stackedAreaChart.downloadSvg('product-revenue-stacked-area.svg');
      if (statusBadge && ok) statusBadge.textContent = 'Exported SVG';
    });
    document.getElementById('btn-export-stacked-area-png')?.addEventListener('click', async () => {
      const ok = await stackedAreaChart.downloadPng('product-revenue-stacked-area.png', 2);
      if (statusBadge && ok) statusBadge.textContent = 'Exported PNG';
    });
  }

  const bulletHost = document.getElementById('standalone-bullet');
  if (bulletHost) {
    const scenarioSel = document.getElementById('bullet-scenario') as HTMLSelectElement | null;
    const bandLegendChk = document.getElementById('bullet-show-bands') as HTMLInputElement | null;
    const valueLabelsChk = document.getElementById('bullet-show-values') as HTMLInputElement | null;
    const bulletStatus = document.getElementById('bullet-status');
    const bulletSummary = document.getElementById('bullet-summary');

    const revenueRows = [
      { region: 'North America', subtitle: 'Enterprise + Core', actual: 1080000, target: 1000000 },
      { region: 'EMEA', subtitle: 'DACH & Benelux', actual: 740000, target: 900000 },
      { region: 'APAC', subtitle: 'ANZ & Singapore', actual: 940000, target: 850000 },
      { region: 'UKI', subtitle: 'UK & Ireland', actual: 520000, target: 650000 },
      { region: 'LATAM', subtitle: 'Brazil & Mexico', actual: 640000, target: 600000 },
    ];
    const attainmentRows = [
      { region: 'North America', subtitle: 'Enterprise + Core', actual: 1.08, target: 1.0 },
      { region: 'EMEA', subtitle: 'DACH & Benelux', actual: 0.82, target: 1.0 },
      { region: 'APAC', subtitle: 'ANZ & Singapore', actual: 1.11, target: 1.0 },
      { region: 'UKI', subtitle: 'UK & Ireland', actual: 0.8, target: 1.0 },
      { region: 'LATAM', subtitle: 'Brazil & Mexico', actual: 1.07, target: 1.0 },
    ];

    const renderBulletSummary = (regionName: string | null) => {
      if (!bulletSummary) return;
      bulletSummary.innerHTML = '';
      const strong = document.createElement('strong');
      strong.textContent = 'Regional Target Check: ';
      bulletSummary.appendChild(strong);
      const isAttainment = scenarioSel?.value === 'attainment';
      const rows = isAttainment ? attainmentRows : revenueRows;
      const targetRow = rows.find((r) => r.region === regionName) ?? rows[1]!;
      const diff = targetRow.actual - targetRow.target;
      const diffPct = ((diff / targetRow.target) * 100).toFixed(1);
      const sign = diff >= 0 ? '+' : '-';
      const fmt = (v: number) =>
        isAttainment ? `${Math.round(v * 100)}%` : `$${Math.round(v).toLocaleString()}`;
      const bandName = isAttainment
        ? targetRow.actual <= 0.8
          ? 'Below Plan'
          : targetRow.actual <= 1.0
            ? 'On Track'
            : 'Strong'
        : targetRow.actual <= 600000
          ? 'Below Plan'
          : targetRow.actual <= 950000
            ? 'On Track'
            : 'Strong';
      const span = document.createElement('span');
      span.textContent = `${targetRow.region}: Actual ${fmt(targetRow.actual)} vs Target ${fmt(targetRow.target)} (${diff >= 0 ? 'above' : 'below'} target by ${sign}${fmt(Math.abs(diff))} / ${sign}${Math.abs(Number(diffPct)).toFixed(1)}%, band: ${bandName}).`;
      bulletSummary.appendChild(span);
    };

    const buildBulletOptions = (): ChartOptions => {
      const isAttainment = scenarioSel?.value === 'attainment';
      const bands = isAttainment
        ? [
            { label: 'Below Plan', max: 0.8 },
            { label: 'On Track', max: 1.0 },
            { label: 'Strong', max: 1.25 },
          ]
        : [
            { label: 'Below Plan', max: 600000 },
            { label: 'On Track', max: 950000 },
            { label: 'Strong', max: 1200000 },
          ];
      return {
        type: 'bullet',
        caption: isAttainment ? 'Regional Quota Attainment Bullet Chart' : 'Regional Revenue Bullet Chart',
        xField: 'region',
        yField: 'actual',
        valueFormat: isAttainment ? 'percent' : 'currency',
        xAxis: { title: isAttainment ? 'Quota Attainment (%)' : 'Quarterly Revenue (USD)' },
        bullet: {
          targetField: 'target',
          subtitleField: 'subtitle',
          bands,
          min: 0,
          max: isAttainment ? 1.25 : 1200000,
          showBandLegend: bandLegendChk?.checked ?? true,
          showValueLabels: valueLabelsChk?.checked ?? true,
        },
        data: isAttainment ? attainmentRows : revenueRows,
        onSelect: (ev) => {
          const r = String(ev.value);
          bulletChart.setSelectedCategory(r);
          renderBulletSummary(r);
        },
      };
    };

    const bulletChart = new Chart(bulletHost, buildBulletOptions());
    mountedDemoCharts.push(bulletChart);
    renderBulletSummary(null);

    const refreshBullet = () => {
      bulletChart.update(buildBulletOptions());
      if (bulletStatus) {
        bulletStatus.textContent = '3 above / 2 below target';
      }
      renderBulletSummary(null);
    };

    scenarioSel?.addEventListener('change', refreshBullet);
    bandLegendChk?.addEventListener('change', refreshBullet);
    valueLabelsChk?.addEventListener('change', refreshBullet);

    document.getElementById('btn-export-bullet-svg')?.addEventListener('click', () => {
      const ok = bulletChart.downloadSvg('regional-bullet-chart.svg');
      if (bulletStatus && ok) bulletStatus.textContent = 'Exported SVG';
    });
    document.getElementById('btn-export-bullet-png')?.addEventListener('click', async () => {
      const ok = await bulletChart.downloadPng('regional-bullet-chart.png', 2);
      if (bulletStatus && ok) bulletStatus.textContent = 'Exported PNG';
    });
  }

  const ganttHost = document.getElementById('standalone-gantt');
  if (ganttHost) {
    const ganttProgChk = document.getElementById('gantt-show-progress') as HTMLInputElement | null;
    const ganttStatus = document.getElementById('gantt-status');
    const ganttRows = [
      { task: 'Architecture Spec', phase: 'Design', start: '2026-03-01T00:00:00Z', end: '2026-03-05T00:00:00Z', progress: 100 },
      { task: 'API Contracts', phase: 'Engineering', start: '2026-03-04T00:00:00Z', end: '2026-03-10T00:00:00Z', progress: 80 },
      { task: 'SVG & Canvas Layer', phase: 'Engineering', start: '2026-03-07T00:00:00Z', end: '2026-03-14T00:00:00Z', progress: 55 },
      { task: 'WCAG AA Verification', phase: 'Quality', start: '2026-03-12T00:00:00Z', end: '2026-03-17T00:00:00Z', progress: 30 },
      { task: 'Release Gate', phase: 'Release', start: '2026-03-18T00:00:00Z', end: '2026-03-18T00:00:00Z', milestone: true },
    ];
    const buildGanttOptions = (): ChartOptions => ({
      type: 'gantt',
      caption: 'Q1 Delivery Gantt Timeline',
      xField: 'task',
      gantt: {
        startField: 'start',
        endField: 'end',
        groupField: 'phase',
        progressField: 'progress',
        milestoneField: 'milestone',
        todayLine: '2026-03-11T00:00:00Z',
        showProgress: ganttProgChk?.checked ?? true,
      },
      data: ganttRows,
      onSelect: (ev) => {
        ganttChart.setSelectedCategory(ev.value);
        if (ganttStatus) ganttStatus.textContent = `Selected: ${String(ev.value)}`;
      },
    });
    const ganttChart = new Chart(ganttHost, buildGanttOptions());
    mountedDemoCharts.push(ganttChart);
    ganttProgChk?.addEventListener('change', () => ganttChart.update(buildGanttOptions()));
  }

  const gaugeHost = document.getElementById('standalone-gauge');
  if (gaugeHost) {
    const sweepSel = document.getElementById('gauge-sweep-mode') as HTMLSelectElement | null;
    const valSel = document.getElementById('gauge-scenario-val') as HTMLSelectElement | null;
    const buildGaugeOpts = (): ChartOptions => {
      const isWide = sweepSel?.value === 'wide';
      const val = Number(valSel?.value ?? '86');
      return {
        type: 'gauge',
        xField: 'metric',
        yField: 'value',
        gauge: {
          min: 0,
          max: 100,
          target: 80,
          startAngle: isWide ? -225 : -180,
          endAngle: isWide ? 45 : 0,
          subtext: 'Target 80% SLA',
          bands: [
            { label: 'At Risk', max: 50, color: '#ef4444' },
            { label: 'Warning', max: 75, color: '#f59e0b' },
            { label: 'Healthy', max: 100, color: '#10b981' },
          ],
        },
        data: [{ metric: 'SLA Attainment', value: Number.isFinite(val) ? val : 86 }],
      };
    };
    const gaugeChart = new Chart(gaugeHost, buildGaugeOpts());
    mountedDemoCharts.push(gaugeChart);
    sweepSel?.addEventListener('change', () => gaugeChart.update(buildGaugeOpts()));
    valSel?.addEventListener('change', () => gaugeChart.update(buildGaugeOpts()));
  }

  const radarHost = document.getElementById('standalone-radar');
  if (radarHost) {
    const shapeSel = document.getElementById('radar-grid-shape') as HTMLSelectElement | null;
    const radarData = [
      { dimension: 'Speed', platform: 92, benchmark: 76 },
      { dimension: 'Reliability', platform: 88, benchmark: 82 },
      { dimension: 'Usability', platform: 85, benchmark: 74 },
      { dimension: 'Security', platform: 95, benchmark: 84 },
      { dimension: 'Scalability', platform: 90, benchmark: 78 },
    ];
    const buildRadarOpts = (): ChartOptions => ({
      type: 'radar',
      xField: 'dimension',
      showLegend: true,
      radar: {
        gridShape: shapeSel?.value === 'circle' ? 'circle' : 'polygon',
        levels: 4,
        min: 0,
        max: 100,
      },
      series: [
        { key: 'platform', label: 'Platform' },
        { key: 'benchmark', label: 'Benchmark' },
      ],
      data: radarData,
    });
    const radarChart = new Chart(radarHost, buildRadarOpts());
    mountedDemoCharts.push(radarChart);
    shapeSel?.addEventListener('change', () => radarChart.update(buildRadarOpts()));
  }

  const dumbbellHost = document.getElementById('standalone-dumbbell');
  if (dumbbellHost) {
    const varSel = document.getElementById('dumbbell-variant') as HTMLSelectElement | null;
    const sortSel = document.getElementById('dumbbell-sort') as HTMLSelectElement | null;
    const dumbbellData = [
      { region: 'North America', q1: 48, q4: 79 },
      { region: 'EMEA', q1: 42, q4: 68 },
      { region: 'APAC', q1: 55, q4: 72 },
      { region: 'LATAM', q1: 51, q4: 44 },
      { region: 'UKI', q1: 39, q4: 61 },
    ];
    const buildDumbbellOpts = (): ChartOptions => ({
      type: 'dumbbell',
      xField: 'region',
      dumbbell: {
        startField: 'q1',
        endField: 'q4',
        startLabel: 'Q1 Score',
        endLabel: 'Q4 Score',
        variant: varSel?.value === 'rangeBar' ? 'rangeBar' : 'dumbbell',
        sortBy: (sortSel?.value as 'none' | 'delta' | 'end' | 'start') ?? 'none',
        colorByDirection: true,
        showDeltaLabels: true,
      },
      data: dumbbellData,
    });
    const dumbbellChart = new Chart(dumbbellHost, buildDumbbellOpts());
    mountedDemoCharts.push(dumbbellChart);
    varSel?.addEventListener('change', () => dumbbellChart.update(buildDumbbellOpts()));
    sortSel?.addEventListener('change', () => dumbbellChart.update(buildDumbbellOpts()));
  }

  const calendarHost = document.getElementById('standalone-calendar-heatmap');
  if (calendarHost) {
    const weekSel = document.getElementById('calendar-week-start') as HTMLSelectElement | null;
    const scaleSel = document.getElementById('calendar-color-scale') as HTMLSelectElement | null;
    const calData: Array<{ date: string; deploys: number }> = [];
    const baseMs = Date.UTC(2026, 0, 5);
    for (let d = 0; d < 112; d++) {
      if (d % 7 === 6 && d % 14 !== 6) continue;
      const dt = new Date(baseMs + d * 86_400_000);
      const iso = dt.toISOString().slice(0, 10);
      calData.push({ date: iso, deploys: ((d * 7 + 3) % 19) + 1 });
    }
    const buildCalendarOpts = (): ChartOptions => ({
      type: 'calendarHeatmap',
      xField: 'date',
      valueField: 'deploys',
      calendarHeatmap: {
        dateField: 'date',
        valueField: 'deploys',
        weekStart: weekSel?.value === '1' ? 1 : 0,
        colorScale: scaleSel?.value === 'diverging' ? 'diverging' : 'sequential',
      },
      data: calData,
    });
    const calendarChart = new Chart(calendarHost, buildCalendarOpts());
    mountedDemoCharts.push(calendarChart);
    weekSel?.addEventListener('change', () => calendarChart.update(buildCalendarOpts()));
    scaleSel?.addEventListener('change', () => calendarChart.update(buildCalendarOpts()));
  }

  const candlestickHost = document.getElementById('standalone-candlestick');
  if (candlestickHost) {
    const varSel = document.getElementById('candlestick-variant') as HTMLSelectElement | null;
    const hollowChk = document.getElementById('candlestick-hollow-up') as HTMLInputElement | null;
    const ohlcData = [
      { day: 'Mon', open: 142, high: 149, low: 139, close: 147 },
      { day: 'Tue', open: 147, high: 152, low: 144, close: 145 },
      { day: 'Wed', open: 145, high: 148, low: 138, close: 140 },
      { day: 'Thu', open: 140, high: 150, low: 139, close: 149 },
      { day: 'Fri', open: 149, high: 156, low: 146, close: 154 },
      { day: 'Mon 2', open: 154, high: 158, low: 150, close: 151 },
    ];
    const buildCandlestickOpts = (): ChartOptions => ({
      type: 'candlestick',
      xField: 'day',
      valueFormat: 'currency',
      candlestick: {
        openField: 'open',
        highField: 'high',
        lowField: 'low',
        closeField: 'close',
        variant: varSel?.value === 'ohlc' ? 'ohlc' : 'candlestick',
        hollowUp: hollowChk?.checked ?? true,
      },
      data: ohlcData,
    });
    const candleChart = new Chart(candlestickHost, buildCandlestickOpts());
    mountedDemoCharts.push(candleChart);
    varSel?.addEventListener('change', () => candleChart.update(buildCandlestickOpts()));
    hollowChk?.addEventListener('change', () => candleChart.update(buildCandlestickOpts()));
  }

  const sunburstHost = document.getElementById('standalone-sunburst');
  if (sunburstHost) {
    const lblChk = document.getElementById('sunburst-show-labels') as HTMLInputElement | null;
    const sunburstData = [
      { division: 'Cloud', product: 'Compute', revenue: 420000 },
      { division: 'Cloud', product: 'Storage', revenue: 260000 },
      { division: 'Cloud', product: 'Network', revenue: 150000 },
      { division: 'Analytics', product: 'BI Studio', revenue: 310000 },
      { division: 'Analytics', product: 'Data Engine', revenue: 215000 },
      { division: 'Services', product: 'Advisory', revenue: 165000 },
      { division: 'Services', product: 'Training', revenue: 95000 },
    ];
    const buildSunburstOpts = (): ChartOptions => ({
      type: 'sunburst',
      valueFormat: 'currency',
      sunburst: {
        hierarchyFields: ['division', 'product'],
        sizeField: 'revenue',
        showLabels: lblChk?.checked ?? true,
        showCenterTotal: true,
      },
      data: sunburstData,
    });
    const sunburstChart = new Chart(sunburstHost, buildSunburstOpts());
    mountedDemoCharts.push(sunburstChart);
    lblChk?.addEventListener('change', () => sunburstChart.update(buildSunburstOpts()));
  }

  const barHost = document.getElementById('standalone-bar');
  if (barHost) {
    mountedDemoCharts.push(
      new Chart(barHost, {
        type: 'bar',
        xField: 'quarter',
        yField: 'revenue',
        valueFormat: 'currency',
        yAxis: { title: 'Revenue', valueFormat: 'currency' },
        data: [
          { quarter: 'Q1', revenue: 310000 },
          { quarter: 'Q2', revenue: 407000 },
          { quarter: 'Q3', revenue: 474000 },
          { quarter: 'Q4', revenue: 571000 },
        ],
      })
    );
  }

  const areaHost = document.getElementById('standalone-area');
  if (areaHost) {
    mountedDemoCharts.push(
      new Chart(areaHost, {
        type: 'area',
        xField: 'month',
        yField: 'activeUsers',
        valueFormat: 'compact',
        crosshair: true,
        data: [
          { month: 'Jan', activeUsers: 18400 },
          { month: 'Feb', activeUsers: 21900 },
          { month: 'Mar', activeUsers: 24700 },
          { month: 'Apr', activeUsers: 29100 },
          { month: 'May', activeUsers: 33800 },
          { month: 'Jun', activeUsers: 38200 },
        ],
      })
    );
  }

  const pieHost = document.getElementById('standalone-pie');
  if (pieHost) {
    mountedDemoCharts.push(
      new Chart(pieHost, {
        type: 'pie',
        xField: 'channel',
        yField: 'revenue',
        valueFormat: 'currency',
        data: [
          { channel: 'Direct', revenue: 482000 },
          { channel: 'Partner', revenue: 265000 },
          { channel: 'Self-Serve', revenue: 194000 },
          { channel: 'Marketplace', revenue: 112000 },
        ],
      })
    );
  }

  const kpiHost = document.getElementById('standalone-kpi');
  if (kpiHost) {
    mountedDemoCharts.push(
      new Chart(kpiHost, {
        type: 'kpi',
        yField: 'arr',
        valueFormat: 'currency',
        kpiLabel: 'Annual Recurring Revenue',
        kpiSubtext: '+24.8% YoY across 4 regions',
        data: [{ arr: 2480000 }],
      })
    );
  }
  return mountedDemoCharts;
}
