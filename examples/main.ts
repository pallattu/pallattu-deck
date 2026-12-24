import { Chart } from '@pallattu/charts';
import { parseCsv } from '@pallattu/data';
import { Table } from '@pallattu/table';
import {
  Deck,
  applyThemeTokensToElement,
  buildChartOptionsFromExplanation,
  buildDeckConfigFromExplanation,
  buildTableOptionsFromExplanation,
  createConfigFromTemplate,
  createDefaultConfig,
  decodeConfigFromHash,
  encodeConfigToHash,
  registerDeckElement,
  registerTheme,
  type DashboardTemplateId,
  type DeckOpenAnalysisEvent,
  type DeckThemeTokens,
} from '@pallattu/deck';
import { DOC_PAGES } from './docs-content.js';
import {
  DocsController,
  copyTextWithFeedback,
  focusAndHighlightTarget,
  initQuickSearch,
  type SearchEntry,
} from './docs-ui.js';
import { attachDemoCodeDrawers } from './demo-code.js';
import {
  DOC_TO_INLINE_TARGET_MAP,
  initInlineComponentDocs,
  type ComponentViewMode,
} from './inline-component-docs.js';
import { initNavDropdowns } from './nav-menus.js';
import { detachInstallPill, placeInstallPillInBody } from './install-pill.js';
import { initStartHere, type StartHereController } from './start-here.js';
import { getDedicatedProductDomainUrl, persistTheme, readStoredTheme, resolveSiteUrls } from './site-theme.js';
import { initStandaloneCharts } from './charts-demo.js';
import { initStandaloneTable } from './table-demo.js';
import { initStandaloneLayout } from './layout-demo.js';

let transportDemoPromise: Promise<void> | null = null;
function loadTransportDemo(): Promise<void> {
  if (!transportDemoPromise) {
    transportDemoPromise = import('./transport-demo.js').then((m) => m.initStandaloneTransport());
  }
  return transportDemoPromise;
}

let ingestDemoPromise: Promise<void> | null = null;
function loadIngestDemo(): Promise<void> {
  if (!ingestDemoPromise) {
    ingestDemoPromise = import('./ingest-demo.js').then((m) => m.initStandaloneIngest());
  }
  return ingestDemoPromise;
}

let scheduleDemoPromise: Promise<void> | null = null;
function loadScheduleDemo(): Promise<void> {
  if (!scheduleDemoPromise) {
    scheduleDemoPromise = import('./schedule-demo.js').then((m) => m.initStandaloneSchedule());
  }
  return scheduleDemoPromise;
}

let flowDemoPromise: Promise<void> | null = null;
function loadFlowDemo(): Promise<void> {
  if (!flowDemoPromise) {
    flowDemoPromise = import('./flow-demo.js').then((m) => m.initStandaloneFlow());
  }
  return flowDemoPromise;
}

let queryDemoPromise: Promise<void> | null = null;
function loadQueryDemo(): Promise<void> {
  if (!queryDemoPromise) {
    queryDemoPromise = import('./query-demo.js').then((m) => m.initStandaloneQuery());
  }
  return queryDemoPromise;
}

let diffDemoPromise: Promise<void> | null = null;
function loadDiffDemo(): Promise<void> {
  if (!diffDemoPromise) {
    diffDemoPromise = import('./diff-demo.js').then((m) => m.initStandaloneDiff());
  }
  return diffDemoPromise;
}

let formsDemoPromise: Promise<void> | null = null;
function loadFormsDemo(): Promise<void> {
  if (!formsDemoPromise) {
    formsDemoPromise = import('./forms-demo.js').then((m) => m.initStandaloneForms());
  }
  return formsDemoPromise;
}

let uiDemoPromise: Promise<void> | null = null;
function loadUiDemo(): Promise<void> {
  if (!uiDemoPromise) {
    uiDemoPromise = Promise.all([
      import('./ui-demo.js').then((m) => m.initStandaloneUi()),
      import('./reference-ops-app.js').then((m) => m.initReferenceOpsApp()),
    ]).then(() => undefined);
  }
  return uiDemoPromise;
}

let exportDemoPromise: Promise<void> | null = null;
function loadExportDemo(): Promise<void> {
  if (!exportDemoPromise) {
    exportDemoPromise = import('./export-demo.js').then((m) => m.initStandaloneExport());
  }
  return exportDemoPromise;
}

import {
  EXPLAIN_ORDERS,
  EXPLAIN_RETURNS,
  makeExplainNumberDemoConfig,
} from './returns-explain-fixture.js';
import {
  RETURNS_DEMO_ORDERS,
  RETURNS_DEMO_RETURNS,
  makeBlankReturnsReportConfig,
  makeFinishedReturnsReportConfig,
} from './returns-report-fixture.js';
import { QUARTERLY_WINDOW_ROWS, makeQuarterlyWindowsConfig } from './windows-report-fixture.js';

registerDeckElement();

const STORAGE_KEY = 'pallattu-deck-demo-v5';

const toastEl = document.getElementById('demo-toast');
let toastTimer: ReturnType<typeof setTimeout> | null = null;
function showToast(message: string): void {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.style.display = 'block';
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.style.display = 'none';
  }, 2400);
}

type SiteProduct = 'studio' | 'table' | 'charts' | 'transport' | 'ingest' | 'schedule' | 'flow' | 'query' | 'diff' | 'forms' | 'ui' | 'export' | 'layout';

const PRODUCT_INSTALL_COMMANDS: Record<SiteProduct, string> = {
  studio: 'npm i @pallattu/deck',
  table: 'npm i @pallattu/table',
  charts: 'npm i @pallattu/charts',
  transport: 'npm i @pallattu/transport',
  ingest: 'npm i @pallattu/ingest',
  schedule: 'npm i @pallattu/schedule',
  flow: 'npm i @pallattu/flow',
  query: 'npm i @pallattu/query',
  diff: 'npm i @pallattu/diff',
  forms: 'npm i @pallattu/forms',
  ui: 'npm i @pallattu/ui',
  export: 'npm i @pallattu/export',
  layout: 'npm i @pallattu/layout',
};

const PRODUCT_LABELS: Record<SiteProduct, string> = {
  studio: 'Deck',
  table: 'Table',
  charts: 'Charts',
  transport: 'Transport',
  ingest: 'Ingest',
  schedule: 'Schedule',
  flow: 'Flow',
  query: 'Query',
  diff: 'Diff',
  forms: 'Forms',
  ui: 'UI Kit',
  export: 'Export',
  layout: 'Foundations',
};

let activeProduct: SiteProduct = 'studio';
let activeInstallCommand = PRODUCT_INSTALL_COMMANDS.studio;

function getProductForDoc(docId: string): SiteProduct | null {
  if (docId.startsWith('table-')) return 'table';
  if (docId.startsWith('charts-')) return 'charts';
  if (docId.startsWith('studio-')) return 'studio';
  if (docId.startsWith('transport-')) return 'transport';
  if (docId.startsWith('ingest-')) return 'ingest';
  if (docId.startsWith('schedule-')) return 'schedule';
  if (docId.startsWith('flow-')) return 'flow';
  if (docId.startsWith('query-')) return 'query';
  if (docId.startsWith('diff-')) return 'diff';
  if (docId.startsWith('forms-')) return 'forms';
  if (docId.startsWith('ui-')) return 'ui';
  if (docId.startsWith('export-')) return 'export';
  return null;
}

// Copy install pill
document.getElementById('btn-copy-install')?.addEventListener('click', async () => {
  const status = document.getElementById('copy-install-status');
  await copyTextWithFeedback(status, activeInstallCommand, {
    defaultLabel: 'Copy',
    durationMs: 1500,
  });
});

import { salesRows } from './sales-demo-data.js';

function makeDefaultDemoConfig() {
  return createDefaultConfig({
    id: 'sales-analytics-v4',
    title: 'Sales Analytics Overview',
    filterControls: [
      { id: 'filter-region', datasetId: 'sales', field: 'region', label: 'Region', kind: 'multiSelect' },
      { id: 'filter-category', datasetId: 'sales', field: 'category', label: 'Category', kind: 'select' },
      { id: 'filter-revenue', datasetId: 'sales', field: 'revenue', label: 'Revenue', kind: 'range' },
      { id: 'filter-date', datasetId: 'sales', field: 'orderDate', label: 'Date', kind: 'dateRange' },
    ],
    widgets: [
      {
        id: 'kpi-revenue',
        type: 'kpi',
        title: 'Total Revenue',
        position: { x: 0, y: 0, w: 4, h: 2 },
        query: {
          datasetId: 'sales',
          aggregations: [{ field: 'revenue', op: 'sum', as: 'totalRevenue' }],
        },
        options: {
          yField: 'totalRevenue',
          kpiLabel: 'Across active selection',
          valueFormat: 'currency',
        },
      },
      {
        id: 'kpi-units',
        type: 'kpi',
        title: 'Units Sold',
        position: { x: 4, y: 0, w: 4, h: 2 },
        query: {
          datasetId: 'sales',
          aggregations: [{ field: 'units', op: 'sum', as: 'totalUnits' }],
        },
        options: {
          yField: 'totalUnits',
          kpiLabel: 'Total licenses & packages',
          valueFormat: 'number',
        },
      },
      {
        id: 'kpi-orders',
        type: 'kpi',
        title: 'Orders',
        position: { x: 8, y: 0, w: 4, h: 2 },
        query: {
          datasetId: 'sales',
          aggregations: [{ field: '*', op: 'count', as: 'orderCount' }],
        },
        options: {
          yField: 'orderCount',
          kpiLabel: 'Click any bar or slice to cross-filter',
          valueFormat: 'number',
        },
      },
      {
        id: 'chart-region',
        type: 'chart',
        title: 'Revenue by Region',
        position: { x: 0, y: 2, w: 6, h: 4 },
        query: {
          datasetId: 'sales',
          groupBy: ['region'],
          aggregations: [{ field: 'revenue', op: 'sum', as: 'revenue' }],
          sort: [{ field: 'revenue', direction: 'desc' }],
        },
        options: {
          chartType: 'bar',
          xField: 'region',
          yField: 'revenue',
          valueFormat: 'currency',
        },
      },
      {
        id: 'chart-monthly-stacked',
        type: 'chart',
        title: 'Monthly Revenue by Category',
        position: { x: 6, y: 2, w: 6, h: 4 },
        query: {
          datasetId: 'sales',
          groupBy: ['month', 'category'],
          aggregations: [{ field: 'revenue', op: 'sum', as: 'revenue' }],
        },
        options: {
          chartType: 'stackedBar',
          xField: 'month',
          seriesField: 'category',
          yField: 'revenue',
          valueFormat: 'currency',
          referenceLine: { value: 120000, label: 'Target $120K' },
        },
      },
      {
        id: 'chart-category',
        type: 'chart',
        title: 'Revenue by Category',
        position: { x: 0, y: 6, w: 4, h: 4 },
        query: {
          datasetId: 'sales',
          groupBy: ['category'],
          aggregations: [{ field: 'revenue', op: 'sum', as: 'revenue' }],
          sort: [{ field: 'revenue', direction: 'desc' }],
        },
        options: {
          chartType: 'donut',
          xField: 'category',
          yField: 'revenue',
          valueFormat: 'currency',
        },
      },
      {
        id: 'table-orders',
        type: 'table',
        title: 'Order Explorer',
        position: { x: 4, y: 6, w: 8, h: 4 },
        query: {
          datasetId: 'sales',
          computedFields: [
            { as: 'unitPrice', op: 'div', left: 'revenue', right: 'units', label: 'Unit Price' },
          ],
          sort: [{ field: 'revenue', direction: 'desc' }],
        },
        options: {
          selectable: true,
          columnFilters: true,
          columns: [
            { key: 'id', label: 'Order ID', width: 100, pinned: 'left' },
            { key: 'orderDate', label: 'Date', width: 100 },
            { key: 'region', label: 'Region', width: 90 },
            { key: 'category', label: 'Category', width: 100 },
            { key: 'rep', label: 'Rep', width: 100 },
            { key: 'units', label: 'Units', width: 70, align: 'right', valueFormat: 'number' },
            {
              key: 'unitPrice',
              label: 'Unit Price',
              width: 95,
              align: 'right',
              valueFormat: 'currency',
              thresholds: [
                { gte: 3100, color: '#059669' },
                { lte: 2900, color: '#dc2626' },
              ],
            },
            {
              key: 'revenue',
              label: 'Revenue',
              width: 115,
              align: 'right',
              valueFormat: 'currency',
              dataBar: true,
            },
          ],
        },
      },
    ],
  });
}

// 1. Full Studio (@pallattu/deck)
const hashConfig = decodeConfigFromHash(window.location.hash);
const savedJson = localStorage.getItem(STORAGE_KEY);
const previewEl = document.getElementById('config-preview')!;

const studioSaveModeSelect = document.getElementById('select-studio-save-mode') as HTMLSelectElement | null;

const QUARTERLY_DRILL_ORDERS = [
  { orderId: 'ORD-301', quarter: 'Q1', region: 'North America', customer: 'Northstar', product: 'Platform', revenue: 42000, status: 'Fulfilled' },
  { orderId: 'ORD-302', quarter: 'Q1', region: 'EMEA', customer: 'Bergmann', product: 'Analytics', revenue: 28000, status: 'Fulfilled' },
  { orderId: 'ORD-303', quarter: 'Q1', region: 'APAC', customer: 'PacificTel', product: 'Services', revenue: 19000, status: 'Fulfilled' },
  { orderId: 'ORD-304', quarter: 'Q2', region: 'North America', customer: 'Solstice', product: 'Platform', revenue: 51000, status: 'Fulfilled' },
  { orderId: 'ORD-305', quarter: 'Q2', region: 'EMEA', customer: 'KlaraPay', product: 'Analytics', revenue: 34000, status: 'Fulfilled' },
  { orderId: 'ORD-306', quarter: 'Q2', region: 'APAC', customer: 'Vanguard', product: 'Platform', revenue: 39000, status: 'Fulfilled' },
  { orderId: 'ORD-307', quarter: 'Q3', region: 'North America', customer: 'Redwood', product: 'Platform', revenue: 64000, status: 'Fulfilled' },
  { orderId: 'ORD-308', quarter: 'Q3', region: 'EMEA', customer: 'Vitesse', product: 'Platform', revenue: 46000, status: 'Pending' },
  { orderId: 'ORD-309', quarter: 'Q3', region: 'EMEA', customer: 'Helios AG', product: 'Analytics', revenue: 31000, status: 'Fulfilled' },
  { orderId: 'ORD-310', quarter: 'Q3', region: 'APAC', customer: 'HarborNet', product: 'Services', revenue: 27000, status: 'Fulfilled' },
  { orderId: 'ORD-311', quarter: 'Q4', region: 'North America', customer: 'Crestline', product: 'Platform', revenue: 72000, status: 'Fulfilled' },
  { orderId: 'ORD-312', quarter: 'Q4', region: 'EMEA', customer: 'NordicCloud', product: 'Analytics', revenue: 49000, status: 'Fulfilled' },
  { orderId: 'ORD-313', quarter: 'Q4', region: 'APAC', customer: 'MetroBank', product: 'Platform', revenue: 44000, status: 'Pending' },
];

function makeQuarterlyDrillConfig() {
  return createDefaultConfig({
    id: 'quarterly-drill-demo',
    title: 'Quarterly Sales Drill Path',
    pages: [
      { id: 'quarterly-overview', title: 'Quarterly Overview' },
      { id: 'order-detail', title: 'Order Detail' },
    ],
    activePageId: 'quarterly-overview',
    filterControls: [
      { id: 'qd-region', datasetId: 'quarterly_orders', field: 'region', label: 'Region', kind: 'select' },
    ],
    actions: [
      {
        id: 'drill-quarter-orders',
        label: 'Open Order Detail',
        sourceWidgetId: 'q-revenue-chart',
        trigger: 'select',
        kind: 'navigatePage',
        targetPageId: 'order-detail',
        parameterMappings: [{ sourceField: 'quarter', targetField: 'quarter', operator: 'eq' }],
        filterScope: 'dataset',
        targetDatasetId: 'quarterly_orders',
        resetBehavior: 'restoreOrigin',
      },
    ],
    widgets: [
      {
        id: 'q-total-kpi',
        type: 'kpi',
        title: 'Total Quarterly Revenue',
        pageId: 'quarterly-overview',
        position: { x: 0, y: 0, w: 4, h: 2 },
        query: {
          datasetId: 'quarterly_orders',
          aggregations: [{ field: 'revenue', op: 'sum', as: 'revenue' }],
        },
        options: { yField: 'revenue', valueFormat: 'currency', kpiLabel: 'Click any quarter to drill' },
      },
      {
        id: 'q-revenue-chart',
        type: 'chart',
        title: 'Quarterly Revenue (Select Quarter to Open Orders)',
        pageId: 'quarterly-overview',
        position: { x: 4, y: 0, w: 8, h: 4 },
        query: {
          datasetId: 'quarterly_orders',
          groupBy: ['quarter'],
          aggregations: [{ field: 'revenue', op: 'sum', as: 'revenue' }],
          sort: [{ field: 'quarter', direction: 'asc' }],
        },
        options: {
          chartType: 'bar',
          xField: 'quarter',
          yField: 'revenue',
          valueFormat: 'currency',
          showLegend: false,
        },
      },
      {
        id: 'q-detail-kpi',
        type: 'kpi',
        title: 'Selected Orders Revenue',
        pageId: 'order-detail',
        position: { x: 0, y: 0, w: 4, h: 2 },
        query: {
          datasetId: 'quarterly_orders',
          aggregations: [{ field: 'revenue', op: 'sum', as: 'revenue' }],
        },
        options: { yField: 'revenue', valueFormat: 'currency', kpiLabel: 'Filtered by drill selection' },
      },
      {
        id: 'q-order-table',
        type: 'table',
        title: 'Matching Quarter Orders',
        pageId: 'order-detail',
        position: { x: 0, y: 2, w: 12, h: 5 },
        query: { datasetId: 'quarterly_orders' },
        options: {
          searchable: true,
          exportable: true,
          columns: [
            { key: 'orderId', label: 'Order ID', width: 110 },
            { key: 'quarter', label: 'Quarter', width: 90 },
            { key: 'region', label: 'Region', width: 130 },
            { key: 'customer', label: 'Customer', width: 140 },
            { key: 'product', label: 'Product', width: 120 },
            { key: 'status', label: 'Status', width: 110 },
            { key: 'revenue', label: 'Revenue', align: 'right', valueFormat: 'currency' },
          ],
        },
      },
    ],
  });
}

const REGIONAL_BOOKMARK_ORDERS = [
  { orderId: 'ORD-401', region: 'North America', customer: 'Northstar', product: 'Platform', status: 'On Time', revenue: 64000 },
  { orderId: 'ORD-402', region: 'North America', customer: 'Crestline', product: 'Analytics', status: 'On Time', revenue: 48000 },
  { orderId: 'ORD-403', region: 'EMEA', customer: 'Vitesse', product: 'Platform', status: 'Delayed', revenue: 52000 },
  { orderId: 'ORD-404', region: 'EMEA', customer: 'Helios AG', product: 'Analytics', status: 'Delayed', revenue: 37000 },
  { orderId: 'ORD-405', region: 'EMEA', customer: 'Bergmann', product: 'Services', status: 'On Time', revenue: 29000 },
  { orderId: 'ORD-406', region: 'EMEA', customer: 'NordicCloud', product: 'Platform', status: 'Escalated', revenue: 61000 },
  { orderId: 'ORD-407', region: 'APAC', customer: 'PacificTel', product: 'Platform', status: 'Delayed', revenue: 33000 },
  { orderId: 'ORD-408', region: 'APAC', customer: 'Vanguard', product: 'Services', status: 'On Time', revenue: 41000 },
  { orderId: 'ORD-409', region: 'North America', customer: 'Solstice', product: 'Services', status: 'Delayed', revenue: 24000 },
];

function makeNamedViewsConfig() {
  return createDefaultConfig({
    id: 'named-views-demo',
    title: 'Operations Exceptions & Named Views',
    pages: [
      { id: 'national-overview', title: 'National Overview' },
      { id: 'regional-exceptions', title: 'Regional Exceptions' },
    ],
    activePageId: 'national-overview',
    activeBookmarkId: 'bm-national',
    filterControls: [
      { id: 'nv-region', datasetId: 'regional_orders', field: 'region', label: 'Region', kind: 'select' },
    ],
    bookmarks: [
      {
        id: 'bm-national',
        name: 'National Overview',
        description: 'All regions summary across National Overview page',
        activePageId: 'national-overview',
        filters: [],
        widgetStates: {},
        scope: { includePage: true, includeFilters: true, includeWidgetStates: true },
      },
      {
        id: 'bm-regional-exceptions',
        name: 'Regional Exceptions',
        description: 'EMEA delayed shipments sorted by revenue on Exceptions page',
        activePageId: 'regional-exceptions',
        filters: [
          {
            id: 'nv-region',
            datasetId: 'regional_orders',
            field: 'region',
            operator: 'eq',
            value: 'EMEA',
            scope: 'dataset',
            targetDatasetId: 'regional_orders',
            provenance: { source: 'filter-bar', label: 'Region' },
          },
        ],
        widgetStates: {
          'nv-exceptions-table': {
            searchQuery: 'Delayed',
            sorts: [{ key: 'revenue', direction: 'desc' }],
          },
        },
        scope: { includePage: true, includeFilters: true, includeWidgetStates: true },
      },
    ],
    widgets: [
      {
        id: 'nv-kpi-national',
        type: 'kpi',
        title: 'National Order Revenue',
        pageId: 'national-overview',
        position: { x: 0, y: 0, w: 4, h: 2 },
        query: {
          datasetId: 'regional_orders',
          aggregations: [{ field: 'revenue', op: 'sum', as: 'revenue' }],
        },
        options: { yField: 'revenue', valueFormat: 'currency', kpiLabel: 'Switch views above' },
      },
      {
        id: 'nv-region-chart',
        type: 'chart',
        title: 'Revenue by Region',
        pageId: 'national-overview',
        position: { x: 4, y: 0, w: 8, h: 4 },
        query: {
          datasetId: 'regional_orders',
          groupBy: ['region'],
          aggregations: [{ field: 'revenue', op: 'sum', as: 'revenue' }],
        },
        options: { chartType: 'bar', xField: 'region', yField: 'revenue', valueFormat: 'currency' },
      },
      {
        id: 'nv-overview-table',
        type: 'table',
        title: 'All Regional Orders',
        pageId: 'national-overview',
        position: { x: 0, y: 4, w: 12, h: 4 },
        query: { datasetId: 'regional_orders' },
        options: {
          searchable: true,
          columns: [
            { key: 'orderId', label: 'Order ID', width: 110 },
            { key: 'region', label: 'Region', width: 130 },
            { key: 'customer', label: 'Customer', width: 140 },
            { key: 'status', label: 'Status', width: 110 },
            { key: 'revenue', label: 'Revenue', align: 'right', valueFormat: 'currency' },
          ],
        },
      },
      {
        id: 'nv-kpi-exceptions',
        type: 'kpi',
        title: 'Filtered Exceptions Revenue',
        pageId: 'regional-exceptions',
        position: { x: 0, y: 0, w: 4, h: 2 },
        query: {
          datasetId: 'regional_orders',
          aggregations: [{ field: 'revenue', op: 'sum', as: 'revenue' }],
        },
        options: { yField: 'revenue', valueFormat: 'currency', kpiLabel: 'Regional bookmark active' },
      },
      {
        id: 'nv-exceptions-table',
        type: 'table',
        title: 'Regional Exceptions Queue',
        pageId: 'regional-exceptions',
        position: { x: 0, y: 2, w: 12, h: 5 },
        query: { datasetId: 'regional_orders' },
        options: {
          searchable: true,
          exportable: true,
          columns: [
            { key: 'orderId', label: 'Order ID', width: 110 },
            { key: 'region', label: 'Region', width: 130 },
            { key: 'customer', label: 'Customer', width: 140 },
            { key: 'product', label: 'Product', width: 120 },
            { key: 'status', label: 'Status', width: 110 },
            { key: 'revenue', label: 'Revenue', align: 'right', valueFormat: 'currency' },
          ],
        },
      },
    ],
  });
}

const PARAM_DEMO_ROWS = [
  { quarter: '2026-Q1', region: 'North America', revenue: 110000, margin: 44000 },
  { quarter: '2026-Q1', region: 'EMEA', revenue: 85000, margin: 34000 },
  { quarter: '2026-Q2', region: 'North America', revenue: 125000, margin: 52000 },
  { quarter: '2026-Q2', region: 'EMEA', revenue: 95000, margin: 41000 },
  { quarter: '2026-Q3', region: 'North America', revenue: 105000, margin: 43000 },
  { quarter: '2026-Q3', region: 'EMEA', revenue: 70000, margin: 29000 },
  { quarter: '2026-Q4', region: 'North America', revenue: 145000, margin: 64000 },
  { quarter: '2026-Q4', region: 'EMEA', revenue: 105000, margin: 47000 },
];

function makeParametersDemoConfig() {
  return createDefaultConfig({
    id: 'parameters-demo',
    title: 'Typed Parameters & Conditional Presentation',
    parameters: [
      {
        id: 'metric',
        label: 'Metric',
        type: 'string',
        defaultValue: 'revenue',
        allowedValues: [
          { value: 'revenue', label: 'Revenue' },
          { value: 'margin', label: 'Gross Margin' },
        ],
      },
      {
        id: 'target',
        label: 'Quarterly Target',
        type: 'number',
        defaultValue: 180000,
        min: 50000,
        max: 500000,
        step: 10000,
      },
      {
        id: 'showDetail',
        label: 'Show Detail Breakdown',
        type: 'boolean',
        defaultValue: false,
      },
    ],
    parameterValues: {
      metric: 'revenue',
      target: 180000,
      showDetail: false,
    },
    widgets: [
      {
        id: 'param-kpi',
        type: 'kpi',
        title: 'Total {{paramLabel.metric}}',
        position: { x: 0, y: 0, w: 4, h: 2 },
        query: {
          datasetId: 'param_metrics',
          aggregations: [{ field: '$param.metric', op: 'sum', as: 'selected_total' }],
        },
        options: {
          yField: 'selected_total',
          valueFormat: 'currency',
          palette: 'ocean',
          kpiLabel: 'Target: {{param.target}}',
        },
        conditionalPresentation: [
          {
            id: 'margin-tone',
            when: { parameterId: 'metric', operator: 'eq', value: 'margin' },
            options: {
              palette: 'emerald',
              kpiLabel: 'Margin Focus (Target: {{param.target}})',
            },
            tone: 'positive',
          },
        ],
      },
      {
        id: 'param-chart',
        type: 'chart',
        title: 'Quarterly {{paramLabel.metric}} vs Target',
        position: { x: 4, y: 0, w: 8, h: 4 },
        query: {
          datasetId: 'param_metrics',
          groupBy: ['quarter'],
          aggregations: [{ field: '$param.metric', op: 'sum', as: 'metric_total' }],
          postCalculatedFields: [
            {
              as: 'variance',
              label: 'Variance vs Target',
              expression: 'metric_total - param.target',
            },
          ],
          sort: [{ field: 'quarter', direction: 'asc' }],
        },
        options: {
          chartType: 'bar',
          xField: 'quarter',
          yField: 'metric_total',
          valueFormat: 'currency',
          palette: 'ocean',
          referenceLine: { value: '$param.target', label: 'Target {{param.target}}' },
        },
        conditionalPresentation: [
          {
            id: 'chart-margin-style',
            when: { parameterId: 'metric', operator: 'eq', value: 'margin' },
            options: { palette: 'emerald' },
            tone: 'positive',
          },
        ],
      },
      {
        id: 'param-detail-table',
        type: 'table',
        title: 'Quarterly {{paramLabel.metric}} & Target Variance',
        position: { x: 0, y: 4, w: 12, h: 4 },
        visibleWhen: { parameterId: 'showDetail', operator: 'isTrue' },
        query: {
          datasetId: 'param_metrics',
          groupBy: ['quarter', 'region'],
          aggregations: [{ field: '$param.metric', op: 'sum', as: 'selected_total' }],
          postCalculatedFields: [
            {
              as: 'variance',
              label: 'Variance vs Target',
              expression: 'selected_total - param.target',
            },
          ],
          sort: [
            { field: 'quarter', direction: 'asc' },
            { field: 'region', direction: 'asc' },
          ],
        },
        options: {
          searchable: true,
          columns: [
            { key: 'quarter', label: 'Quarter', width: 120 },
            { key: 'region', label: 'Region', width: 150 },
            { key: 'selected_total', label: 'Selected Metric', align: 'right', valueFormat: 'currency' },
            { key: 'variance', label: 'Variance vs Target', align: 'right', valueFormat: 'currency' },
          ],
        },
      },
    ],
  });
}

function makePageCompositionConfig() {
  return createDefaultConfig({
    id: 'page-composition-demo',
    title: 'Board Packet: Page Composition & Print',
    sections: [
      {
        id: 'sec-summary',
        title: 'Executive Summary',
        description: 'Top-line revenue snapshot and board commentary',
        order: 0,
        collapsible: true,
      },
      {
        id: 'sec-performance',
        title: 'Regional Performance',
        description: 'Quarter-over-quarter regional revenue breakdown',
        order: 1,
        collapsible: true,
      },
      {
        id: 'sec-appendix',
        title: 'Order Audit Appendix',
        description: 'Starts on a dedicated printed page with repeated header',
        order: 2,
        collapsible: true,
        pageBreakBefore: true,
      },
    ],
    narrowLayout: [
      { widgetId: 'comp-kpi', order: 0 },
      { widgetId: 'comp-chart', order: 1 },
      { widgetId: 'comp-table', order: 2 },
      { widgetId: 'comp-note', order: 3, hidden: true },
    ],
    pagination: {
      pageSize: 'letter',
      orientation: 'portrait',
      repeatHeader: '{{title}} | Page {{page}} of {{pageCount}}',
      repeatFooter: 'Pallattu Board Packet | Page {{page}} of {{pageCount}}',
      maxRowsPerPage: 8,
      showPageNumbers: true,
    },
    widgets: [
      {
        id: 'comp-kpi',
        type: 'kpi',
        title: 'Total Revenue',
        sectionId: 'sec-summary',
        position: { x: 0, y: 0, w: 4, h: 2 },
        query: {
          datasetId: 'param_metrics',
          aggregations: [{ field: 'revenue', op: 'sum', as: 'revenue' }],
        },
        options: {
          yField: 'revenue',
          valueFormat: 'currency',
          kpiLabel: 'FY 2026 Combined',
        },
      },
      {
        id: 'comp-note',
        type: 'text',
        title: 'Desktop Executive Note',
        sectionId: 'sec-summary',
        position: { x: 4, y: 0, w: 8, h: 2 },
        options: {
          content:
            'This desktop summary block is hidden on narrow screens while the KPI, chart, and audit table stack in custom priority order.',
        },
      },
      {
        id: 'comp-chart',
        type: 'chart',
        title: 'Quarterly Revenue by Region',
        sectionId: 'sec-performance',
        position: { x: 0, y: 2, w: 12, h: 4 },
        query: {
          datasetId: 'param_metrics',
          groupBy: ['quarter', 'region'],
          aggregations: [{ field: 'revenue', op: 'sum', as: 'revenue' }],
          sort: [{ field: 'quarter', direction: 'asc' }],
        },
        options: {
          chartType: 'stackedBar',
          xField: 'quarter',
          yField: 'revenue',
          seriesField: 'region',
          valueFormat: 'currency',
          palette: 'ocean',
        },
      },
      {
        id: 'comp-table',
        type: 'table',
        title: 'Regional Order Audit',
        sectionId: 'sec-appendix',
        position: { x: 0, y: 6, w: 12, h: 4 },
        query: {
          datasetId: 'param_metrics',
          sort: [{ field: 'quarter', direction: 'asc' }],
        },
        options: {
          searchable: true,
          exportable: true,
          columns: [
            { key: 'quarter', label: 'Quarter', width: 120 },
            { key: 'region', label: 'Region', width: 150 },
            { key: 'revenue', label: 'Revenue', align: 'right', valueFormat: 'currency' },
            { key: 'margin', label: 'Gross Margin', align: 'right', valueFormat: 'currency' },
          ],
        },
      },
    ],
  });
}

const explainAnalysisDialog = document.getElementById('explain-analysis-modal') as HTMLDialogElement | null;
const explainAnalysisTitle = document.getElementById('explain-analysis-title');
const explainAnalysisMeta = document.getElementById('explain-analysis-meta');
const explainAnalysisMount = document.getElementById('explain-analysis-mount');
let carriedAnalysisCleanup: (() => void) | null = null;

function closeCarriedAnalysisModal(): void {
  carriedAnalysisCleanup?.();
  carriedAnalysisCleanup = null;
  if (explainAnalysisDialog?.open) {
    explainAnalysisDialog.close();
  }
}

document.getElementById('btn-explain-analysis-close')?.addEventListener('click', closeCarriedAnalysisModal);
explainAnalysisDialog?.addEventListener('close', () => {
  carriedAnalysisCleanup?.();
  carriedAnalysisCleanup = null;
});

function handleOpenCarriedAnalysis(event: DeckOpenAnalysisEvent): void {
  if (event.target === 'studio') {
    const carriedConfig = buildDeckConfigFromExplanation(event.explanation, event.question);
    if (event.question.datasetId === 'explain_orders') {
      carriedConfig.relationships = makeExplainNumberDemoConfig().relationships;
    }
    deck.closeExplainDrawer();
    deck.loadConfig(carriedConfig);
    deck.setMode('view');
    showToast(`Opened Studio analysis for ${event.explanation.title}`);
    return;
  }

  if (!explainAnalysisDialog || !explainAnalysisMount) return;
  carriedAnalysisCleanup?.();
  carriedAnalysisCleanup = null;
  explainAnalysisMount.innerHTML = '';

  const groupingSummary =
    event.explanation.grouping.length > 0
      ? event.explanation.grouping.map((g) => `${g.field}=${String(g.value)}`).join(', ')
      : 'None';
  const filterCount = event.explanation.activeFilters.length;
  if (explainAnalysisMeta) {
    explainAnalysisMeta.textContent = `Measure: ${event.explanation.measureLabel} | Grouping: ${groupingSummary} | Carried filters: ${filterCount}${event.explanation.splitByField ? ` | Split by: ${event.explanation.splitByField}` : ''}`;
  }

  if (event.target === 'table') {
    if (explainAnalysisTitle) {
      explainAnalysisTitle.textContent = `Table View: ${event.explanation.title}`;
    }
    const tableOpts = buildTableOptionsFromExplanation(event.explanation);
    const tbl = new Table(explainAnalysisMount, {
      rows: tableOpts.rows,
      columns: tableOpts.columns.map((c) => ({ key: c.key, label: c.label })),
      searchable: true,
      exportable: true,
      height: 360,
    });
    carriedAnalysisCleanup = () => tbl.destroy();
  } else {
    if (explainAnalysisTitle) {
      explainAnalysisTitle.textContent = `Chart View: ${event.explanation.title}`;
    }
    const chartOpts = buildChartOptionsFromExplanation(event.explanation);
    const ch = new Chart(explainAnalysisMount, {
      ...chartOpts,
      height: 340,
      dataLabels: 'all',
    });
    carriedAnalysisCleanup = () => ch.destroy();
  }

  if (!explainAnalysisDialog.open) {
    explainAnalysisDialog.showModal();
  }
}

const WORKSPACE_OPS_ROWS = [
  { id: 'OP-1', account: 'Northstar Systems', region: 'North', revenue: 145000, trend: [92, 108, 114, 132, 145] },
  { id: 'OP-2', account: 'Meridian Labs', region: 'West', revenue: 98000, trend: [71, 74, 82, 89, 98] },
  { id: 'OP-3', account: 'Harbor Health', region: 'East', revenue: 182000, trend: [154, 160, 168, 179, 182] },
  { id: 'OP-4', account: 'Canyon Logistics', region: 'South', revenue: 64000, trend: [51, 49, 54, 60, 64] },
];

const WORKSPACE_FLOW_ROWS = [
  { source: 'Organic', target: 'Enterprise', value: 420 },
  { source: 'Organic', target: 'Pro', value: 640 },
  { source: 'Paid', target: 'Enterprise', value: 280 },
  { source: 'Paid', target: 'Pro', value: 390 },
  { source: 'Enterprise', target: 'Renewed', value: 620 },
  { source: 'Enterprise', target: 'Churned', value: 80 },
  { source: 'Pro', target: 'Renewed', value: 870 },
  { source: 'Pro', target: 'Churned', value: 160 },
];

const deck = new Deck({
  config: hashConfig ?? savedJson ?? makeDefaultDemoConfig(),
  enableExplain: true,
  datasets: [
    { id: 'sales', name: 'Sales Orders', rows: salesRows },
    { id: 'orders', name: 'Orders (Returns Demo)', rows: RETURNS_DEMO_ORDERS },
    { id: 'returns', name: 'Returns (Returns Demo)', rows: RETURNS_DEMO_RETURNS },
    { id: 'explain_orders', name: 'Orders (Explain 8% Demo)', rows: EXPLAIN_ORDERS },
    { id: 'explain_returns', name: 'Returns (Explain 8% Demo)', rows: EXPLAIN_RETURNS },
    { id: 'quarterly_windows', name: 'Quarterly Revenue (Windows)', rows: QUARTERLY_WINDOW_ROWS },
    { id: 'quarterly_orders', name: 'Quarterly Orders (Drill Demo)', rows: QUARTERLY_DRILL_ORDERS },
    { id: 'regional_orders', name: 'Regional Orders (Named Views)', rows: REGIONAL_BOOKMARK_ORDERS },
    { id: 'param_metrics', name: 'Quarterly Metrics (Parameters)', rows: PARAM_DEMO_ROWS },
    { id: 'workspace_ops', name: 'Operations Accounts (Workspace)', rows: WORKSPACE_OPS_ROWS },
    { id: 'workspace_flow', name: 'Pipeline Conversion Flow', rows: WORKSPACE_FLOW_ROWS },
  ],
  mode: 'view',
  onOpenAnalysis: handleOpenCarriedAnalysis,
  async onSave(config, meta) {
    const mode = studioSaveModeSelect?.value ?? 'instant';
    if (mode === 'slow') {
      await new Promise((r) => setTimeout(r, 500));
    } else if (mode === 'conflict') {
      await new Promise((r) => setTimeout(r, 120));
      showToast('Save conflict: server revision is ahead. Switch save mode to Instant and retry.');
      return { conflict: true, revision: meta.revision + 2, message: 'Server has a newer revision' };
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    syncPreview();
    showToast(`Saved dashboard (rev ${meta.revision + 1})`);
    return { revision: meta.revision + 1 };
  },
  onDrillThrough(ev) {
    showToast(`Drill-through: ${ev.field} = ${String(ev.value)}`);
  },
});

// Register runnable custom widget matching the Studio Modeling & Widgets API guide
deck.registerWidget({
  type: 'status-banner',
  label: 'Status Banner',
  defaultSize: { w: 12, h: 2 },
  validateOptions: (opts) => {
    const msg = opts?.message;
    return typeof msg === 'string' && msg.trim().length > 0
      ? null
      : 'options.message must be a non-empty string';
  },
  mount(ctx) {
    const el = document.createElement('div');
    el.className = 'demo-status-banner-widget';
    el.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;gap:12px;height:100%;padding:12px 16px;border-radius:8px;background:var(--pd-surface-subtle);border:1px solid var(--pd-border);font-size:13px;';
    const render = (widget: typeof ctx.widget) => {
      const msg = String(widget.options?.message ?? 'All systems operational');
      const severity = String(widget.options?.severity ?? 'ok');
      el.innerHTML = `<strong>Custom Widget (status-banner)</strong><span>${msg}</span><span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;background:var(--accent-soft);color:var(--accent);">${severity}</span>`;
    };
    render(ctx.widget);
    ctx.container.appendChild(el);
    return {
      update(nextWidget) {
        render(nextWidget);
      },
      destroy() {
        el.remove();
      },
    };
  },
});

document.getElementById('btn-add-custom-widget')?.addEventListener('click', () => {
  deck.addWidget({
    id: `custom-banner-${Date.now()}`,
    type: 'status-banner',
    title: 'System Status (Custom Plugin)',
    options: { message: 'All regional pipelines healthy (custom WidgetDefinition)', severity: 'Healthy' },
  });
  showToast('Added runnable status-banner custom widget');
});

document.getElementById('btn-add-invalid-widget')?.addEventListener('click', () => {
  deck.addWidget({
    id: `invalid-banner-${Date.now()}`,
    type: 'status-banner',
    title: 'Invalid Custom Widget (Isolated Error)',
    options: { message: '' },
  });
  showToast('Added status-banner with invalid options to demonstrate error isolation');
});

function syncPreview(): void {
  previewEl.textContent = deck.exportConfigJSON(true);
}

deck.on('change', syncPreview);
deck.mount('#deck-mount');
syncPreview();

// Hydrate cross-site links for local dev vs *.pallattu.dev production hosts
const siteUrls = resolveSiteUrls();
document.querySelectorAll<HTMLAnchorElement>('[data-site-link]').forEach((anchor) => {
  const key = anchor.dataset.siteLink;
  if (key === 'hub') anchor.href = siteUrls.hub;
  else if (key === 'deck') anchor.href = siteUrls.deck;
  else if (key === 'flow') anchor.href = siteUrls.flow;
});

// Sync outer body theme if restored config or cross-subdomain cookie is dark
const savedConfigTheme = savedJson ? deck.exportConfig().theme : null;
const initialThemeMode = savedConfigTheme
  ? savedConfigTheme.endsWith('dark')
    ? 'dark'
    : 'light'
  : readStoredTheme('light');
if (initialThemeMode === 'dark') {
  document.body.classList.add('dark');
  if (!savedConfigTheme) {
    deck.setTheme('dark');
  }
}

// Template selector
const templateSelect = document.getElementById('select-template') as HTMLSelectElement | null;
const returnsGuideBanner = document.getElementById('returns-guide-banner');
const returnsGuideTitle = document.getElementById('returns-guide-title');

function syncReturnsGuideBanner(templateVal: string): void {
  const isReturns = templateVal === 'returns-finished' || templateVal === 'returns-blank';
  if (returnsGuideBanner) {
    returnsGuideBanner.style.display = isReturns ? 'block' : 'none';
  }
  if (returnsGuideTitle) {
    returnsGuideTitle.textContent =
      templateVal === 'returns-blank'
        ? 'Returns Report Walkthrough: Blank Starting Point (Edit Mode)'
        : 'Returns Report Walkthrough: Finished Report (orders + returns)';
  }
}

templateSelect?.addEventListener('change', () => {
  const val = templateSelect.value;
  if (val === 'default') {
    deck.loadConfig(makeDefaultDemoConfig());
    deck.setMode('view');
  } else if (val === 'returns-finished') {
    deck.loadConfig(makeFinishedReturnsReportConfig());
    deck.setMode('view');
  } else if (val === 'returns-blank') {
    deck.loadConfig(makeBlankReturnsReportConfig());
    deck.setMode('edit');
  } else if (val === 'windows-yoy') {
    deck.loadConfig(makeQuarterlyWindowsConfig());
    deck.setMode('view');
  } else if (val === 'quarterly-drill') {
    deck.loadConfig(makeQuarterlyDrillConfig());
    deck.setMode('view');
  } else if (val === 'named-views') {
    deck.loadConfig(makeNamedViewsConfig());
    deck.setMode('view');
  } else if (val === 'parameters') {
    deck.loadConfig(makeParametersDemoConfig());
    deck.setMode('view');
  } else if (val === 'page-composition') {
    deck.loadConfig(makePageCompositionConfig());
    deck.setMode('view');
  } else if (val === 'explain-number') {
    deck.loadConfig(makeExplainNumberDemoConfig());
    deck.setMode('view');
  } else if (val === 'workspace-ops') {
    deck.loadConfig(
      createConfigFromTemplate('workspace-ops', {
        datasetId: 'workspace_ops',
        flowDatasetId: 'workspace_flow',
        dimensionField: 'region',
        measureField: 'revenue',
      })
    );
    deck.setMode('view');
  } else {
    deck.loadConfig(
      createConfigFromTemplate(val as DashboardTemplateId, {
        datasetId: 'sales',
        dimensionField: 'region',
        measureField: 'revenue',
      })
    );
  }
  syncReturnsGuideBanner(val);
  if (document.body.classList.contains('studio-subpage-mode')) {
    syncStudioSubpageHeader(val);
    if (!window.location.hash.startsWith('#deck=')) {
      window.history.replaceState(null, '', `#studio/${val}`);
    }
  }
  showToast(`Loaded template: ${templateSelect.options[templateSelect.selectedIndex]?.text ?? val}`);
});

document.getElementById('btn-returns-load-finished')?.addEventListener('click', () => {
  if (templateSelect) {
    templateSelect.value = 'returns-finished';
    templateSelect.dispatchEvent(new Event('change'));
  }
});

document.getElementById('btn-returns-load-blank')?.addEventListener('click', () => {
  if (templateSelect) {
    templateSelect.value = 'returns-blank';
    templateSelect.dispatchEvent(new Event('change'));
  }
});

document.getElementById('btn-returns-reopen')?.addEventListener('click', () => {
  const json = deck.exportConfigJSON(false);
  localStorage.setItem(STORAGE_KEY, json);
  deck.loadConfig(json);
  deck.setMode('view');
  syncPreview();
  showToast('Saved JSON and reopened report against host datasets');
});

// Import/Export JSON modal
const modal = document.getElementById('json-modal') as HTMLDialogElement;
const jsonTextarea = document.getElementById('json-textarea') as HTMLTextAreaElement;
const jsonError = document.getElementById('json-error')!;

document.getElementById('btn-json-modal')?.addEventListener('click', () => {
  jsonError.textContent = '';
  jsonTextarea.value = deck.exportConfigJSON(true);
  modal.showModal();
});

document.getElementById('btn-json-close')?.addEventListener('click', () => modal.close());

document.getElementById('btn-json-apply')?.addEventListener('click', () => {
  try {
    deck.loadConfig(jsonTextarea.value);
    localStorage.setItem(STORAGE_KEY, deck.exportConfigJSON(false));
    jsonError.textContent = '';
    modal.close();
    showToast('Loaded JSON config into Studio');
  } catch (err) {
    jsonError.textContent = err instanceof Error ? err.message : String(err);
  }
});

document.getElementById('btn-reset-demo')?.addEventListener('click', () => {
  localStorage.removeItem(STORAGE_KEY);
  if (window.location.hash) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  deck.loadConfig(makeDefaultDemoConfig());
  if (templateSelect) templateSelect.value = 'default';
  syncReturnsGuideBanner('default');
  document.body.classList.remove('dark');
  showToast('Demo reset to defaults');
});

const shareBtn = document.getElementById('btn-share-link');
shareBtn?.addEventListener('click', async () => {
  const hash = encodeConfigToHash(deck.exportConfig());
  history.replaceState(null, '', hash);
  await copyTextWithFeedback(shareBtn, window.location.href, {
    defaultLabel: shareBtn.textContent ?? 'Share Link',
    successLabel: 'Link Copied!',
    failureLabel: 'Copy failed',
    durationMs: 1500,
  });
});

const BRAND_PRESETS: Record<
  string,
  { light: DeckThemeTokens; dark: DeckThemeTokens }
> = {
  default: {
    light: {},
    dark: {},
  },
  emerald: {
    light: {
      accent: '#059669',
      accentHover: '#047857',
      bg: '#f0fdf4',
      surface: '#ffffff',
      surfaceSubtle: '#ecfdf5',
      border: '#bbf7d0',
      radius: '10px',
      chartColors: ['#059669', '#0d9488', '#0284c7', '#65a30d', '#d97706', '#0f766e'],
    },
    dark: {
      accent: '#10b981',
      accentHover: '#059669',
      bg: '#052e16',
      surface: '#064e3b',
      surfaceSubtle: '#065f46',
      border: '#047857',
      radius: '10px',
      chartColors: ['#34d399', '#2dd4bf', '#38bdf8', '#a3e635', '#fbbf24', '#5eead4'],
    },
  },
  terracotta: {
    light: {
      fontFamily: 'Georgia, "Times New Roman", serif',
      accent: '#c2410c',
      accentHover: '#9a3412',
      bg: '#fffbeb',
      surface: '#fffdfa',
      surfaceSubtle: '#fef3c7',
      border: '#fde68a',
      text: '#292524',
      textMuted: '#78716c',
      radius: '4px',
      chartColors: ['#c2410c', '#b45309', '#be123c', '#0f766e', '#6d28d9', '#4d7c0f'],
    },
    dark: {
      fontFamily: 'Georgia, "Times New Roman", serif',
      accent: '#fb923c',
      accentHover: '#f97316',
      bg: '#1c1917',
      surface: '#292524',
      surfaceSubtle: '#44403c',
      border: '#57534e',
      text: '#fafaf9',
      textMuted: '#a8a29e',
      radius: '4px',
      chartColors: ['#fb923c', '#fbbf24', '#fb7185', '#2dd4bf', '#a78bfa', '#a3e635'],
    },
  },
  'high-contrast': {
    light: {
      accent: '#000000',
      accentHover: '#1f2937',
      accentText: '#ffffff',
      bg: '#ffffff',
      surface: '#ffffff',
      surfaceSubtle: '#f3f4f6',
      border: '#111827',
      text: '#000000',
      textMuted: '#1f2937',
      radius: '2px',
      chartColors: ['#000000', '#1d4ed8', '#b91c1c', '#047857', '#7c2d12', '#6d28d9'],
    },
    dark: {
      accent: '#facc15',
      accentHover: '#eab308',
      accentText: '#000000',
      bg: '#000000',
      surface: '#0a0a0a',
      surfaceSubtle: '#171717',
      border: '#facc15',
      text: '#ffffff',
      textMuted: '#e5e7eb',
      radius: '2px',
      chartColors: ['#facc15', '#38bdf8', '#f87171', '#4ade80', '#c084fc', '#fb923c'],
    },
  },
};

for (const [brandId, modes] of Object.entries(BRAND_PRESETS)) {
  if (brandId === 'default') continue;
  registerTheme({ name: `${brandId}-light`, base: 'light', tokens: modes.light });
  registerTheme({ name: `${brandId}-dark`, base: 'dark', tokens: modes.dark });
}

let activeBrand = 'default';
let isDarkMode = document.body.classList.contains('dark') || (deck.exportConfig().theme?.endsWith('dark') ?? false);
let appliedRootThemeProps: string[] = [];
const mountedDemoCharts: Chart[] = [];
let startHereController: StartHereController | null = null;

function applyActiveDemoTheme(): void {
  const mode: 'light' | 'dark' = isDarkMode ? 'dark' : 'light';
  document.body.classList.toggle('dark', isDarkMode);
  persistTheme(mode);

  const presetTokens = BRAND_PRESETS[activeBrand]?.[mode] ?? {};
  appliedRootThemeProps = applyThemeTokensToElement(
    document.documentElement,
    activeBrand === 'default' ? null : presetTokens,
    appliedRootThemeProps
  );
  if (activeBrand !== 'default' && presetTokens.accent) {
    document.documentElement.style.setProperty('--accent', presetTokens.accent);
  } else {
    document.documentElement.style.removeProperty('--accent');
  }

  const deckThemeName = activeBrand === 'default' ? mode : `${activeBrand}-${mode}`;
  deck.setTheme(deckThemeName);

  // Re-render mounted standalone SVG charts so they pick up new --pd-chart-* variables
  mountedDemoCharts.forEach((c) => c.resize());
  startHereController?.refreshTheme();
  window.dispatchEvent(new Event('resize'));
}

document.getElementById('btn-toggle-theme')?.addEventListener('click', () => {
  isDarkMode = !isDarkMode;
  applyActiveDemoTheme();
});

const brandSelect = document.getElementById('select-brand-theme') as HTMLSelectElement | null;
brandSelect?.addEventListener('change', () => {
  activeBrand = brandSelect.value || 'default';
  applyActiveDemoTheme();
  showToast(`Switched brand theme: ${activeBrand}`);
});

// Load CSV / JSON file into live DataEngine
const fileInput = document.getElementById('input-csv-file') as HTMLInputElement;
document.getElementById('btn-load-csv')?.addEventListener('click', () => fileInput.click());
fileInput?.addEventListener('change', async () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  const text = await file.text();
  const baseName = file.name.replace(/\.(csv|json)$/i, '');
  const datasetId = baseName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'uploaded-data';

  let rows: Record<string, unknown>[];
  if (file.name.toLowerCase().endsWith('.json')) {
    const parsed = JSON.parse(text);
    rows = Array.isArray(parsed) ? parsed : [];
  } else {
    rows = parseCsv(text);
  }

  if (rows.length > 0) {
    const registered = deck.registerDataset({ id: datasetId, name: baseName, rows });
    const firstDim = registered.schema.find((f) => f.role === 'dimension')?.name;
    const firstMeasure = registered.schema.find((f) => f.role === 'measure')?.name;

    if (firstDim && firstMeasure) {
      deck.addWidget({
        id: `w-${datasetId}-chart-${Date.now().toString(36)}`,
        type: 'chart',
        title: `${baseName}: ${firstMeasure} by ${firstDim}`,
        query: {
          datasetId,
          groupBy: [firstDim],
          aggregations: [{ field: firstMeasure, op: 'sum', as: firstMeasure }],
        },
        options: { chartType: 'bar', xField: firstDim, yField: firstMeasure },
      });
    }

    deck.addWidget({
      id: `w-${datasetId}-table-${Date.now().toString(36)}`,
      type: 'table',
      title: `${baseName} (${rows.length.toLocaleString()} rows)`,
      query: { datasetId },
    });
    showToast(`Loaded ${rows.length.toLocaleString()} rows from ${file.name}`);
  }
  fileInput.value = '';
});

// Tab switching & sidebar navigation
const tabButtons = document.querySelectorAll<HTMLButtonElement>('[data-tab]');
const tabPanels = document.querySelectorAll<HTMLElement>('.tab-panel');
const sidebarToggleBtn = document.getElementById('btn-toggle-sidebar');
const sidebarBackdrop = document.getElementById('sidebar-backdrop');

function closeMobileSidebar(): void {
  document.body.classList.remove('sidebar-mobile-open');
}

const docButtons = document.querySelectorAll<HTMLButtonElement>('[data-doc]');
const docsRootEl = document.getElementById('docs-content-root');

const docsController = docsRootEl
  ? new DocsController({
      container: docsRootEl,
      onNavigateDoc: (docId) => activateDoc(docId),
      onApplyCustomTheme: (tokens, density) => {
        appliedRootThemeProps = applyThemeTokensToElement(
          document.documentElement,
          tokens,
          appliedRootThemeProps
        );
        if (tokens.accent) {
          document.documentElement.style.setProperty('--accent', tokens.accent);
        }
        deck.setThemeTokens(tokens);
        deck.setDensity(density);
        mountedDemoCharts.forEach((c) => c.resize());
        showToast(`Applied custom theme (${density} density) across the entire site`);
      },
    })
  : null;

const jumpButtons = document.querySelectorAll<HTMLButtonElement>('[data-tab-jump]');
const backToGalleryBtn = document.getElementById('btn-back-to-gallery');
const exampleFocusCrumb = document.getElementById('example-focus-crumb');
let activeFocusParentTab: string | null = null;

const inlineComponentDocs = initInlineComponentDocs({
  onOpenDoc: (docId) => activateDoc(docId),
  onOpenExample: (tab, targetId, label) => activateExamplePage(tab, targetId, label),
  onFrameworkChange: () => {
    const cmd = inlineComponentDocs.getInstallCommandForProduct(activeProduct);
    activeInstallCommand = cmd;
    if (installPillCmdEl) {
      installPillCmdEl.textContent = cmd;
    }
  },
});

function clearExampleFocus(): void {
  document.body.classList.remove('example-focus-mode');
  document.querySelectorAll('.demo-card.focused-example').forEach((c) => {
    c.classList.remove('focused-example');
  });
  jumpButtons.forEach((b) => b.classList.remove('active'));
  activeFocusParentTab = null;
  inlineComponentDocs.resetAllToDemos();
}

const STUDIO_TEMPLATES_META: Record<string, { title: string; description: string }> = {
  default: {
    title: 'Sales Analytics',
    description:
      'Interactive multi-widget dashboard with KPI cards, regional revenue breakdown, category share, and live cross-filtering.',
  },
  'returns-finished': {
    title: 'Order Returns & Joins',
    description:
      'Left-join orders with returns, compute distinct conditional return counts and rates, and highlight the March spike.',
  },
  'returns-blank': {
    title: 'Guided Report Builder (Blank)',
    description:
      'Blank edit-mode starting point wired to the orders and returns datasets so you can author the returns report from scratch.',
  },
  'windows-yoy': {
    title: 'Quarterly Growth (YoY)',
    description:
      'Prior-period YoY percent change, 3-quarter rolling average, regional rank, and share of total across KPIs, charts, and grid.',
  },
  'quarterly-drill': {
    title: 'Quarterly Drill Path',
    description:
      'Select any quarterly revenue bar to open the Order Detail page with mapped quarter filters and navigate back with origin context restored.',
  },
  'named-views': {
    title: 'Named Views & Bookmarks',
    description:
      'Switch between National Overview and Regional Exceptions views with page, filters, and table/chart states saved across reloads.',
  },
  parameters: {
    title: 'Typed Parameters & Conditional Presentation',
    description:
      'Switch metrics from Revenue to Gross Margin across KPI and chart, adjust a numeric target reference line and variance calculation, and toggle a conditional detail breakdown.',
  },
  'page-composition': {
    title: 'Page Composition & Print Layout',
    description:
      'Group widgets into collapsible sections, preview a custom narrow-screen stack without changing desktop coordinates, and inspect paginated sheets with repeated headers.',
  },
  'explain-number': {
    title: 'Explain This Number (8.0% Return Rate)',
    description:
      'Trace the 8.0% return rate across KPI, monthly trend chart, and audit table down to distinct numerator and denominator records, deduplicated return entries, product split reconciliation, and shareable questions.',
  },
  'executive-kpi': {
    title: 'Executive KPI Overview',
    description:
      'Compact executive layout pairing top-line KPI summary cards with high-level trend and category charts.',
  },
  'analytics-grid': {
    title: 'Multi-Page Analytics',
    description:
      'Multi-page Studio report demonstrating tabbed pages, shared filter controls, and mixed chart and table widgets.',
  },
  'workspace-ops': {
    title: 'Operations Workspace & Flow',
    description:
      'Combines KPI cards, a Sankey pipeline conversion chart, and a full workspace Table widget with Set filters, Side Bar, Status Bar, full-row edit, and inline sparklines.',
  },
  blank: {
    title: 'Blank Canvas',
    description:
      'Empty 12-column Studio canvas ready for adding charts, tables, KPI cards, and custom widgets in edit mode.',
  },
};

const templateJumpButtons = document.querySelectorAll<HTMLButtonElement>('[data-template-jump]');
const studioBackHomeBtn = document.getElementById('btn-studio-back-home');
const studioPageCrumb = document.getElementById('studio-page-crumb');
const studioPageTitle = document.getElementById('studio-page-title');
const studioPageDesc = document.getElementById('studio-page-desc');

const productNavButtons = document.querySelectorAll<HTMLButtonElement>('[data-product-nav]');
const productHomeButtons = document.querySelectorAll<HTMLButtonElement>('[data-product-home]');
const docShortcutButtons = document.querySelectorAll<HTMLButtonElement>('[data-doc-shortcut]');
const topDocButtons = document.querySelectorAll<HTMLButtonElement>('[data-top-doc]');
const productsMenuLabelEl = document.getElementById('products-menu-label');
const installPillCmdEl = document.getElementById('install-pill-cmd');
const installPillWrapEl = document.getElementById('hero-install-wrap');

function syncSidebarOverviewHighlight(): void {
  const isHomeView =
    !document.body.classList.contains('docs-mode') &&
    !document.body.classList.contains('studio-subpage-mode') &&
    !document.body.classList.contains('example-focus-mode');
  productHomeButtons.forEach((b) => {
    b.classList.toggle('active', isHomeView && b.dataset.productHome === activeProduct);
  });
}

function setActiveProduct(product: SiteProduct): void {
  activeProduct = product;
  document.body.dataset.product = product;
  activeInstallCommand = inlineComponentDocs.getInstallCommandForProduct(product);
  if (installPillCmdEl) {
    installPillCmdEl.textContent = activeInstallCommand;
  }
  placeInstallPillInBody(installPillWrapEl, product);
  if (productsMenuLabelEl) {
    productsMenuLabelEl.textContent = PRODUCT_LABELS[product];
  }
  productNavButtons.forEach((b) => {
    const match = b.dataset.productNav === product;
    b.classList.toggle('active', match);
    b.setAttribute('aria-current', match ? 'page' : 'false');
  });
  syncSidebarOverviewHighlight();
}

function syncStudioSubpageHeader(templateId: string): void {
  const meta = STUDIO_TEMPLATES_META[templateId] ?? STUDIO_TEMPLATES_META.default!;
  if (studioPageCrumb) studioPageCrumb.textContent = `Studio / ${meta.title}`;
  if (studioPageTitle) studioPageTitle.textContent = meta.title;
  if (studioPageDesc) studioPageDesc.textContent = meta.description;
  const activeJumpKey = templateId === 'returns-blank' ? 'returns-finished' : templateId;
  templateJumpButtons.forEach((b) =>
    b.classList.toggle('active', document.body.classList.contains('studio-subpage-mode') && b.dataset.templateJump === activeJumpKey)
  );
}

function activateStudioTemplatePage(templateId: string): void {
  document.body.classList.remove('docs-mode', 'subpage-mode');
  clearExampleFocus();
  inlineComponentDocs.resetStudioToDemos();
  document.body.classList.add('studio-subpage-mode');
  setActiveProduct('studio');
  placeInstallPillInBody(installPillWrapEl, 'studio');
  tabButtons.forEach((b) => b.classList.remove('active'));
  docButtons.forEach((b) => b.classList.remove('active'));
  tabPanels.forEach((p) => p.classList.toggle('active', p.id === 'tab-studio'));
  if (templateSelect && templateSelect.value !== templateId) {
    templateSelect.value = templateId;
    templateSelect.dispatchEvent(new Event('change'));
  } else if (templateSelect) {
    syncReturnsGuideBanner(templateId);
  }
  syncStudioSubpageHeader(templateId);
  if (!window.location.hash.startsWith('#deck=')) {
    window.history.replaceState(null, '', `#studio/${templateId}`);
  }
  window.scrollTo({ top: 0 });
  closeMobileSidebar();
  requestAnimationFrame(() => {
    mountedDemoCharts.forEach((c) => c.resize());
    window.dispatchEvent(new Event('resize'));
  });
}

studioBackHomeBtn?.addEventListener('click', () => {
  if (window.location.hash.startsWith('#studio/')) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  activateTab('studio', false);
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

function activateTab(target: string, updateHash = true): void {
  const product = (target === 'foundations' ? 'layout' : target) as SiteProduct;
  document.body.classList.remove('docs-mode', 'studio-subpage-mode');
  document.body.classList.toggle('subpage-mode', product !== 'studio');
  clearExampleFocus();
  if (product === 'studio') inlineComponentDocs.resetStudioToDemos();
  setActiveProduct(product);
  tabButtons.forEach((b) => b.classList.toggle('active', b.dataset.tab === product));
  templateJumpButtons.forEach((b) => b.classList.remove('active'));
  docButtons.forEach((b) => b.classList.remove('active'));
  topDocButtons.forEach((b) => b.classList.remove('active'));
  tabPanels.forEach((p) => p.classList.toggle('active', p.id === `tab-${product}`));
  if (product === 'charts') initStandaloneCharts({ showToast, mountedCharts: mountedDemoCharts });
  if (product === 'table') initStandaloneTable({ showToast, mountedCharts: mountedDemoCharts });
  if (product === 'transport') void loadTransportDemo();
  if (product === 'ingest') void loadIngestDemo();
  if (product === 'schedule') void loadScheduleDemo();
  if (product === 'flow') void loadFlowDemo();
  if (product === 'query') void loadQueryDemo();
  if (product === 'diff') void loadDiffDemo();
  if (product === 'forms') void loadFormsDemo();
  if (product === 'ui') void loadUiDemo();
  if (product === 'export') void loadExportDemo();
  if (product === 'layout') initStandaloneLayout();
  if (updateHash && !isSyncingFromHash && !window.location.hash.startsWith('#deck=')) {
    if (product === 'studio') {
      if (window.location.hash) {
        navigatePortalHash('#studio');
      }
    } else {
      navigatePortalHash(`#${product}`);
    }
  }
  window.scrollTo({ top: 0 });
  closeMobileSidebar();
  requestAnimationFrame(() => {
    mountedDemoCharts.forEach((c) => c.resize());
    window.dispatchEvent(new Event('resize'));
  });
}

function activateExamplePage(
  tab: string,
  targetId: string,
  label?: string,
  options?: { view?: ComponentViewMode; docId?: string; sectionId?: string }
): void {
  const product = tab as SiteProduct;
  document.body.classList.remove('docs-mode', 'studio-subpage-mode');
  clearExampleFocus();
  if (product === 'studio') inlineComponentDocs.resetStudioToDemos();
  setActiveProduct(product);
  tabButtons.forEach((b) => b.classList.toggle('active', b.dataset.tab === product));
  templateJumpButtons.forEach((b) => b.classList.remove('active'));
  docButtons.forEach((b) => b.classList.remove('active'));
  topDocButtons.forEach((b) => b.classList.remove('active'));
  tabPanels.forEach((p) => p.classList.toggle('active', p.id === `tab-${product}`));
  if (product === 'charts') initStandaloneCharts({ showToast, mountedCharts: mountedDemoCharts });
  if (product === 'table') initStandaloneTable({ showToast, mountedCharts: mountedDemoCharts });
  if (product === 'transport') void loadTransportDemo();
  if (product === 'ingest') void loadIngestDemo();
  if (product === 'schedule') void loadScheduleDemo();
  if (product === 'flow') void loadFlowDemo();
  if (product === 'query') void loadQueryDemo();
  if (product === 'diff') void loadDiffDemo();
  if (product === 'forms') void loadFormsDemo();
  if (product === 'ui') void loadUiDemo();
  if (product === 'export') void loadExportDemo();
  if (product === 'layout') initStandaloneLayout();

  const targetEl = document.getElementById(targetId);
  const card = targetEl?.closest<HTMLElement>('.demo-card');
  if (card) {
    document.body.classList.add('example-focus-mode');
    syncSidebarOverviewHighlight();
    card.classList.add('focused-example');
    placeInstallPillInBody(installPillWrapEl, product);
    activeFocusParentTab = product;
    jumpButtons.forEach((b) => b.classList.toggle('active', b.dataset.scrollTarget === targetId));
    const sectionName =
      product === 'charts'
        ? 'Charts'
        : product === 'table'
          ? 'Data Grid'
          : product === 'transport'
            ? 'Transport'
            : product === 'ingest'
              ? 'Ingest'
              : product === 'schedule'
                ? 'Schedule'
                : product === 'flow'
                  ? 'Flow'
                  : product === 'query'
                    ? 'Query'
                    : product === 'diff'
                      ? 'Diff'
                      : product === 'forms'
                        ? 'Forms'
                        : product === 'ui'
                          ? 'UI Kit'
                          : product === 'export'
                          ? 'Export'
                          : 'Layout';
    if (backToGalleryBtn) {
      backToGalleryBtn.textContent =
        product === 'ui' ? '← All UI Kit Components' : `← All ${sectionName} Examples`;
    }
    if (exampleFocusCrumb) {
      const heading = label || card.querySelector('h2')?.textContent || targetId;
      exampleFocusCrumb.textContent = `${sectionName} / ${heading}`;
    }

    const defaultView: ComponentViewMode = product === 'ui' ? 'overview' : 'demos';
    const view = options?.view ?? defaultView;
    if (card.hasAttribute('data-inline-docs')) {
      inlineComponentDocs.ensureCardDocsRendered(targetId);
      inlineComponentDocs.setCardView(targetId, view, {
        docId: options?.docId,
        sectionId: options?.sectionId,
        syncHash: false,
      });
    }

    if (!isSyncingFromHash && !window.location.hash.startsWith('#deck=')) {
      const nextHash =
        options?.docId && view === 'api'
          ? `#docs/${options.docId}${options.sectionId ? `/${options.sectionId}` : ''}`
          : card.hasAttribute('data-inline-docs') && view !== defaultView
            ? `#example/${targetId}/${view}`
            : `#example/${targetId}`;
      navigatePortalHash(nextHash);
    }
  }
  window.scrollTo({ top: 0 });
  closeMobileSidebar();
  requestAnimationFrame(() => {
    mountedDemoCharts.forEach((c) => c.resize());
    window.dispatchEvent(new Event('resize'));
  });
}

backToGalleryBtn?.addEventListener('click', () => {
  const parent = activeFocusParentTab ?? 'studio';
  if (window.location.hash.startsWith('#example/')) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  activateTab(parent, parent !== 'studio');
});

function activateDoc(docId: string, sectionId?: string): void {
  const docPage = DOC_PAGES.find((p) => p.id === docId);
  if (docPage) {
    document.title = `${docPage.title} | Pallattu`;
  }
  const inlineTarget = DOC_TO_INLINE_TARGET_MAP[docId];
  if (inlineTarget) {
    if (inlineTarget.product === 'studio') {
      activateTab('studio', false);
      inlineComponentDocs.setStudioView('api', { docId, sectionId });
      if (!isSyncingFromHash && !window.location.hash.startsWith('#deck=')) {
        navigatePortalHash(`#docs/${docId}${sectionId ? `/${sectionId}` : ''}`);
      }
      return;
    }
    const matchingBtn = Array.from(jumpButtons).find(
      (b) => b.dataset.scrollTarget === inlineTarget.mountId
    );
    activateExamplePage(inlineTarget.product, inlineTarget.mountId, matchingBtn?.textContent?.trim(), {
      view: 'api',
      docId,
      sectionId,
    });
    return;
  }

  const mappedProduct = getProductForDoc(docId);
  clearExampleFocus();
  document.body.classList.remove('studio-subpage-mode');
  document.body.classList.add('docs-mode');
  if (mappedProduct) {
    setActiveProduct(mappedProduct);
  } else {
    syncSidebarOverviewHighlight();
  }
  templateJumpButtons.forEach((b) => b.classList.remove('active'));
  docButtons.forEach((b) => b.classList.toggle('active', b.dataset.doc === docId));
  topDocButtons.forEach((b) => b.classList.toggle('active', b.dataset.topDoc === docId));
  tabPanels.forEach((p) => p.classList.toggle('active', p.id === 'tab-docs'));
  detachInstallPill(installPillWrapEl);
  docsController?.renderDoc(docId);
  placeInstallPillInBody(installPillWrapEl, activeProduct);
  if (!isSyncingFromHash && !window.location.hash.startsWith('#deck=')) {
    navigatePortalHash(`#docs/${docId}${sectionId ? `/${sectionId}` : ''}`);
  }
  if (sectionId) {
    requestAnimationFrame(() => {
      focusAndHighlightTarget(document.getElementById(`doc-sec-${sectionId}`));
    });
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  closeMobileSidebar();
}

docButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    activateDoc(btn.dataset.doc!);
  });
});

let isSyncingFromHash = false;
const BASE_DOC_TITLE = document.title;

function navigatePortalHash(nextHash: string): void {
  if (isSyncingFromHash || window.location.hash.startsWith('#deck=')) return;
  if (window.location.hash !== nextHash) {
    window.history.pushState(null, '', nextHash);
  }
}

// Restore doc, studio template, product tab, or focused example page from URL hash
function syncDocFromHash(): void {
  isSyncingFromHash = true;
  try {
    const hash = window.location.hash;
    if (hash.startsWith('#docs/')) {
      const raw = hash.slice('#docs/'.length);
      const slashIdx = raw.indexOf('/');
      const docId = slashIdx >= 0 ? raw.slice(0, slashIdx) : raw;
      const sectionId = slashIdx >= 0 ? raw.slice(slashIdx + 1) : undefined;
      if (DOC_PAGES.some((p) => p.id === docId)) {
        activateDoc(docId, sectionId || undefined);
      }
    } else if (hash.startsWith('#studio/')) {
      const tplId = hash.slice('#studio/'.length);
      if (tplId in STUDIO_TEMPLATES_META) {
        activateStudioTemplatePage(tplId);
      } else if (tplId === 'overview' || tplId === 'api' || tplId === 'accessibility' || tplId === 'demos') {
        activateTab('studio', false);
        inlineComponentDocs.setStudioView(tplId);
      }
    } else if (hash.startsWith('#question=')) {
      activateStudioTemplatePage('explain-number');
      deck.openSavedQuestion(hash);
    } else if (hash.startsWith('#example/')) {
      const raw = hash.slice('#example/'.length);
      let targetId = raw;
      let view: ComponentViewMode | undefined;
      if (raw.endsWith('/overview')) {
        targetId = raw.slice(0, -'/overview'.length);
        view = 'overview';
      } else if (raw.endsWith('/demos')) {
        targetId = raw.slice(0, -'/demos'.length);
        view = 'demos';
      } else if (raw.endsWith('/api')) {
        targetId = raw.slice(0, -'/api'.length);
        view = 'api';
      } else if (raw.endsWith('/docs')) {
        targetId = raw.slice(0, -'/docs'.length);
        view = 'api';
      } else if (raw.endsWith('/accessibility')) {
        targetId = raw.slice(0, -'/accessibility'.length);
        view = 'accessibility';
      }
      const matchingBtn = Array.from(jumpButtons).find(
        (b) => b.dataset.scrollTarget === targetId
      );
      if (matchingBtn?.dataset.tabJump) {
        activateExamplePage(
          matchingBtn.dataset.tabJump,
          targetId,
          matchingBtn.textContent?.trim(),
          { view }
        );
      }
    } else if (
      hash === '#table' ||
      hash === '#charts' ||
      hash === '#transport' ||
      hash === '#ingest' ||
      hash === '#schedule' ||
      hash === '#flow' ||
      hash === '#query' ||
      hash === '#diff' ||
      hash === '#forms' ||
      hash === '#ui' ||
      hash === '#export' ||
      hash === '#layout' ||
      hash === '#foundations'
    ) {
      activateTab(hash.slice(1), false);
    } else if (hash === '' || hash === '#studio') {
      document.title = BASE_DOC_TITLE;
      activateTab('studio', false);
      inlineComponentDocs.setStudioView('demos');
    }
  } finally {
    isSyncingFromHash = false;
  }
}
syncDocFromHash();
window.addEventListener('hashchange', syncDocFromHash);
window.addEventListener('popstate', syncDocFromHash);

// Cmd/Ctrl + K Quick Search across Docs, API symbols, and Live Demos
const qsDialog = document.getElementById('quick-search-modal') as HTMLDialogElement | null;
const qsInput = document.getElementById('quick-search-input') as HTMLInputElement | null;
const qsList = document.getElementById('quick-search-list');
const qsTrigger = document.getElementById('btn-quick-search');

if (qsDialog && qsInput && qsList) {
  const entries: SearchEntry[] = [
    {
      id: 'start-here-intro',
      title: 'Start Here: Beginner Guide, Try It Live & Glossary',
      subtitle: 'Interactive 10-second Table/Chart sandbox, 12 building blocks, architecture diagram, and plain-English terms',
      kind: 'Doc',
      keywords: 'start here beginner overview glossary key terms try it live quickstart tutorial',
      onSelect: () => {
        if (window.location.hash && !window.location.hash.startsWith('#deck=')) {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
        activateTab('studio');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
    {
      id: 'demo-studio',
      title: 'Full Dashboard Studio (@pallattu/deck)',
      subtitle: 'Multi-page reports, drag/resize layout, semantic filters, and templates',
      kind: 'Demo',
      keywords: 'studio dashboard deck drag resize widgets filters templates',
      onSelect: () => activateTab('studio'),
    },
    {
      id: 'demo-charts',
      title: 'Standalone Charts (@pallattu/charts)',
      subtitle: '16 native SVG chart families, zoom/pan, downsampling, and exports',
      kind: 'Demo',
      keywords: 'charts svg bar line scatter waterfall heatmap boxplot histogram downsample',
      onSelect: () => activateTab('charts'),
    },
    {
      id: 'demo-table',
      title: '50K Row Table (@pallattu/table)',
      subtitle: 'Virtualized grid, inline editing, tree data, detail rows, 120-col scroll',
      kind: 'Demo',
      keywords: 'table grid 50k virtualized edit undo tree detail pinned totals csv',
      onSelect: () => activateTab('table'),
    },
    {
      id: 'demo-returns-report',
      title: 'Order Returns & Joins (Studio Walkthrough)',
      subtitle: 'Join orders + returns, distinct conditional counts, returnRate, March spike annotation',
      kind: 'Demo',
      keywords: 'returns report order joins countDistinct whereField postCalculatedFields studio',
      onSelect: () => activateStudioTemplatePage('returns-finished'),
    },
    {
      id: 'demo-windows-yoy',
      title: 'Quarterly Growth (YoY & Window Calculations)',
      subtitle: 'Prior-period YoY %, 3Q rolling average, regional rank, and share of total across KPI, chart, and grid',
      kind: 'Demo',
      keywords: 'quarterly growth yoy rolling average rank share windows postWindowFilters studio',
      onSelect: () => activateStudioTemplatePage('windows-yoy'),
    },
    {
      id: 'demo-quarterly-drill',
      title: 'Quarterly Sales Drill Path (Studio Actions)',
      subtitle: 'Select a quarterly result to open Order Detail with mapped parameters and return with origin context restored',
      kind: 'Demo',
      keywords: 'actions drill path navigatePage parameterMappings filterScope resetBehavior back navigation studio',
      onSelect: () => activateStudioTemplatePage('quarterly-drill'),
    },
    {
      id: 'demo-named-views',
      title: 'Named Views & Bookmarks (Studio)',
      subtitle: 'Save and switch report views capturing page, filters, and table/chart component states across reloads',
      kind: 'Demo',
      keywords: 'bookmarks named views saveBookmark applyBookmark widgetStates persistence reload studio',
      onSelect: () => activateStudioTemplatePage('named-views'),
    },
    {
      id: 'demo-parameters',
      title: 'Typed Parameters & Conditional Presentation (Studio)',
      subtitle: 'Switch metrics across KPIs and charts, bind targets to expressions/reference lines, and reveal conditional sections',
      kind: 'Demo',
      keywords: 'parameters visibleWhen conditionalPresentation DeckParameterConfig expression target metric studio',
      onSelect: () => activateStudioTemplatePage('parameters'),
    },
    {
      id: 'demo-page-composition',
      title: 'Page Composition & Print Layout (Studio)',
      subtitle: 'Group widgets into sections, customize narrow-screen ordering, and preview paginated sheets with repeated headers',
      kind: 'Demo',
      keywords: 'sections narrowLayout pagination pageBreakBefore print preview repeatHeader studio',
      onSelect: () => activateStudioTemplatePage('page-composition'),
    },
    {
      id: 'demo-explain-number',
      title: 'Explain This Number (8.0% Return Rate)',
      subtitle: 'Trace KPI, chart point, and table subtotal metrics to numerator/denominator records, deduplication, split reconciliation, and carried-over views',
      kind: 'Demo',
      keywords: 'explain number lineage numerator denominator deduplicate return rate snapshot live share question studio',
      onSelect: () => {
        activateStudioTemplatePage('explain-number');
        deck.explainWidgetMetric('explain-kpi-8pct');
      },
    },
    {
      id: 'demo-workspace-ops',
      title: 'Operations Workspace & Flow (Studio Template)',
      subtitle: 'KPIs, Sankey conversion flow, and workspace Table widget with Set filters, Side Bar, Status Bar, full-row edit, and sparklines',
      kind: 'Demo',
      keywords: 'workspace-ops studio template sankey sparkline sideBar statusBar filterPopovers groupPanel',
      onSelect: () => activateStudioTemplatePage('workspace-ops'),
    },
    {
      id: 'demo-sankey',
      title: 'Sankey Flow Diagram (@pallattu/charts)',
      subtitle: 'Multi-stage weighted conversion flows with crossing minimization, ribbon highlights, and SVG/PNG export',
      kind: 'Demo',
      keywords: 'sankey flow ribbon stages branching source target weight charts',
      onSelect: () => activateExamplePage('charts', 'standalone-sankey', 'Sankey Flow'),
    },
    {
      id: 'demo-gantt-chart',
      title: 'Read-Only Gantt Timeline (@pallattu/charts)',
      subtitle: 'Phase-grouped timeline bars, progress fills, milestone diamonds, UTC ticks, and today marker',
      kind: 'Demo',
      keywords: 'gantt timeline milestone progress todayLine ChartGanttOptions charts',
      onSelect: () => activateExamplePage('charts', 'standalone-gantt', 'Gantt Timeline'),
    },
    {
      id: 'demo-gauge-chart',
      title: 'Radial Gauge Chart (@pallattu/charts)',
      subtitle: 'Semi-circle and 270-degree arc gauges with threshold bands, target notch, needle, and band legend',
      kind: 'Demo',
      keywords: 'gauge radial arc meter sla target bands needle ChartGaugeOptions charts',
      onSelect: () => activateExamplePage('charts', 'standalone-gauge', 'Gauge Chart'),
    },
    {
      id: 'demo-radar-chart',
      title: 'Multi-Axis Radar Chart (@pallattu/charts)',
      subtitle: 'Polygon and circular radar spider charts comparing multiple series across radial axes',
      kind: 'Demo',
      keywords: 'radar spider polar multi-axis gridShape polygon circle ChartRadarOptions charts',
      onSelect: () => activateExamplePage('charts', 'standalone-radar', 'Radar Chart'),
    },
    {
      id: 'demo-dumbbell-chart',
      title: 'Dumbbell & Range Bar Chart (@pallattu/charts)',
      subtitle: 'Paired before/after dots and range bars with signed delta labels and sorting',
      kind: 'Demo',
      keywords: 'dumbbell rangeBar delta startField endField comparison sortBy charts',
      onSelect: () => activateExamplePage('charts', 'standalone-dumbbell', 'Dumbbell & Range Bar'),
    },
    {
      id: 'demo-calendar-heatmap',
      title: 'Calendar Activity Heatmap (@pallattu/charts)',
      subtitle: 'UTC daily activity calendar grid with Sunday/Monday start, month headers, and color scale legend',
      kind: 'Demo',
      keywords: 'calendarHeatmap calendar grid weekStart dateField daily activity charts',
      onSelect: () => activateExamplePage('charts', 'standalone-calendar-heatmap', 'Calendar Heatmap'),
    },
    {
      id: 'demo-candlestick-chart',
      title: 'Candlestick & OHLC Chart (@pallattu/charts)',
      subtitle: 'Open/High/Low/Close financial price series with hollow-up distinction and OHLC bar toggle',
      kind: 'Demo',
      keywords: 'candlestick ohlc open high low close hollowUp financial charts',
      onSelect: () => activateExamplePage('charts', 'standalone-candlestick', 'Candlestick & OHLC'),
    },
    {
      id: 'demo-sunburst-chart',
      title: 'Sunburst Hierarchy Chart (@pallattu/charts)',
      subtitle: 'Concentric multi-level hierarchy rings with reconciled totals, contrast labels, and center summary',
      kind: 'Demo',
      keywords: 'sunburst hierarchy radial rings partition parent total charts',
      onSelect: () => activateExamplePage('charts', 'standalone-sunburst', 'Sunburst Hierarchy'),
    },
    {
      id: 'demo-geo-map',
      title: 'Geographic Map (@pallattu/charts)',
      subtitle: 'Choropleth regions and lat/lon point markers with unmatched key and missing coordinate diagnostics',
      kind: 'Demo',
      keywords: 'geoMap geographic map choropleth points projection mercator diagnostics charts',
      onSelect: () => activateExamplePage('charts', 'standalone-geo-map', 'Geographic Map'),
    },
    {
      id: 'demo-canvas-plot',
      title: '100K High-Density Canvas Plot Layer (@pallattu/charts)',
      subtitle: 'HiDPI <canvas> plot layer under accessible SVG axes, tooltips, keyboard navigation, and composited exports',
      kind: 'Demo',
      keywords: 'canvas 100k scatter line heatmap renderer auto canvasThreshold charts',
      onSelect: () => activateExamplePage('charts', 'standalone-canvas-plot', '100K Canvas Plot Layer'),
    },
    {
      id: 'demo-explorer-sync',
      title: 'Interactive Explorer & Linked Table Sync',
      subtitle: 'Brush time ranges or click bars to filter a standalone @pallattu/table via createChartTableSyncAdapter',
      kind: 'Demo',
      keywords: 'explorer sync brush linked table createChartTableSyncAdapter zoom navigator',
      onSelect: () => activateExamplePage('charts', 'standalone-explorer', 'Interactive Explorer & Sync'),
    },
    {
      id: 'demo-bubble',
      title: 'Bubble Chart (3-Metric sizeField)',
      subtitle: 'Standalone @pallattu/charts bubble plot with xField, yField, and sizeField',
      kind: 'Demo',
      keywords: 'bubble sizeField scatter multi-variable charts',
      onSelect: () => activateExamplePage('charts', 'standalone-bubble', 'Bubble (sizeField)'),
    },
    {
      id: 'demo-horizontal-stacked',
      title: 'Horizontal Stacked & 100% Normalized Bars (@pallattu/charts)',
      subtitle: 'Horizontal stacked and normalized composition bars with legend filtering and tooltips',
      kind: 'Demo',
      keywords: 'horizontalStackedBar horizontalNormalizedStackedBar horizontal bar stacked charts',
      onSelect: () => activateExamplePage('charts', 'standalone-horizontal-stacked', 'Horizontal Stacked Bar'),
    },
    {
      id: 'demo-diverging-bar',
      title: 'Diverging Sentiment / Tornado Bar (@pallattu/charts)',
      subtitle: 'Mirrored left/right horizontal bars around a centered zero axis with symmetric scale option',
      kind: 'Demo',
      keywords: 'divergingBar tornado sentiment diverging leftSeries rightSeries charts',
      onSelect: () => activateExamplePage('charts', 'standalone-diverging-bar', 'Diverging Bar'),
    },
    {
      id: 'demo-series-styling',
      title: 'Actuals vs Forecast: Series Styling & Selective Labels',
      subtitle: 'Solid actuals, dashed forecast, marker shapes, collision-aware final-value labels, and SVG/PNG export',
      kind: 'Demo',
      keywords: 'lineStyle dashed dotted marker shape hollow dataLabels selective labels actuals forecast',
      onSelect: () => activateExamplePage('charts', 'standalone-series-styling', 'Series Styling & Selective Labels'),
    },
    {
      id: 'demo-normalized',
      title: 'Normalized Stacked Bar (+/- Values)',
      subtitle: '100% composition chart with positive expansion and negative churn/discount series',
      kind: 'Demo',
      keywords: 'normalizedStackedBar stacked mixed sign negative positive charts',
      onSelect: () => activateExamplePage('charts', 'standalone-normalized', 'Normalized Stack (+/-)'),
    },
    {
      id: 'demo-remote-table',
      title: '100K Remote Row Model (Global Sort & Filter)',
      subtitle: 'Block loading over 100,000 deterministic rows honoring global sorts, search, and column filters',
      kind: 'Demo',
      keywords: 'remoteRowSource 100k block loading server sort filter lru cache',
      onSelect: () => activateExamplePage('table', 'standalone-remote-table', '100K Remote Row Model'),
    },
    {
      id: 'demo-edit-lifecycle',
      title: 'Grid Editing Lifecycle, Rollback & Saved View',
      subtitle: 'Delayed/rejected saves, cellRenderer, validate, undo/redo, and save/restore table view',
      kind: 'Demo',
      keywords: 'editing rollback retry onBeforeEditCommit cellRenderer validate save view table',
      onSelect: () => activateExamplePage('table', 'standalone-custom-table', 'Renderers & Validation'),
    },
    {
      id: 'demo-filters-headers',
      title: 'Filter Popovers & Header Menus (@pallattu/table)',
      subtitle: 'Searchable Set Filter with Blanks, numeric/date operators, filter chips, header menus, drag reorder, and XLSX AutoFilter',
      kind: 'Demo',
      keywords: 'set filter filterPopovers headerMenus columnDragReorder chips freezeHeader autoFilter xlsx',
      onSelect: () => activateExamplePage('table', 'standalone-filters-headers-table', 'Filter Popovers & Header Menus'),
    },
    {
      id: 'demo-rich-editors',
      title: 'Spreadsheet Navigation & Rich Editors (@pallattu/table)',
      subtitle: 'Type-to-edit, Tab/Enter cell flow, autocomplete, multiselect, textarea, valueParser, valueSetter, and TSV with headers',
      kind: 'Demo',
      keywords: 'typeToEdit singleClickEdit enterNavigatesVertically autocomplete multiselect textarea valueParser valueSetter',
      onSelect: () => activateExamplePage('table', 'standalone-rich-editors-table', 'Spreadsheet & Rich Editors'),
    },
    {
      id: 'demo-row-crud',
      title: 'Full-Row Edit, Inline CRUD & Row Drag (@pallattu/table)',
      subtitle: 'editMode row validation, Add/Delete row controls, pointer drag handles, pinnedBottomRows, and custom empty overlay',
      kind: 'Demo',
      keywords: 'editMode row startRowEdit allowRowAdd allowRowDelete rowDragReorder pinnedBottomRows emptyOverlayRenderer',
      onSelect: () => activateExamplePage('table', 'standalone-row-crud-table', 'Full-Row Edit, CRUD & Row Drag'),
    },
    {
      id: 'demo-workspace-panels',
      title: 'Workspace Panels, Sparklines & Live Flash (@pallattu/table)',
      subtitle: 'Group bar & display modes, dockable Side Bar, Status Bar, line/bar/area sparklines, and applyTransactionAsync flash',
      kind: 'Demo',
      keywords: 'groupPanel groupDisplayType groupIncludeFooter sideBar statusBar sparkline applyTransactionAsync flashCells',
      onSelect: () => activateExamplePage('table', 'standalone-workspace-table', 'Panels, Sparklines & Live Flash'),
    },
    {
      id: 'demo-conditional-format-table',
      title: 'Conditional Formatting & Native XLSX Rules (@pallattu/table)',
      subtitle: 'Highlight operators, WCAG-contrasted 3-stop color scales, icon sets, and native OpenXML Excel rules',
      kind: 'Demo',
      keywords: 'conditionalFormats highlight colorScale iconSet xlsx conditionalFormatting table',
      onSelect: () => activateExamplePage('table', 'standalone-conditional-format-table', 'Conditional Formatting & XLSX'),
    },
    {
      id: 'demo-transport-cache',
      title: 'TTL Cache, SWR & Invalidation (@pallattu/transport)',
      subtitle: 'Fresh TTL hits, stale-while-revalidate background refresh, Cache-Control, LRU eviction, and invalidation',
      kind: 'Demo',
      keywords: 'transport cache ttl swr stale-while-revalidate lru invalidate Cache-Control',
      onSelect: () => activateExamplePage('transport', 'standalone-transport-cache', 'TTL Cache & SWR'),
    },
    {
      id: 'demo-transport-dedupe',
      title: 'Dedupe & Concurrency Limit (@pallattu/transport)',
      subtitle: 'Coalesce identical parallel GETs and cap concurrent upstream requests in FIFO order',
      kind: 'Demo',
      keywords: 'transport dedupe concurrency limit withDedupe withConcurrencyLimit',
      onSelect: () => activateExamplePage('transport', 'standalone-transport-dedupe', 'Dedupe & Concurrency'),
    },
    {
      id: 'demo-transport-retry',
      title: 'Retry, Backoff & Timeout (@pallattu/transport)',
      subtitle: 'Retry 503/429 responses with Retry-After and enforce per-attempt AbortSignal timeouts',
      kind: 'Demo',
      keywords: 'transport retry backoff timeout withRetry withTimeout TransportError',
      onSelect: () => activateExamplePage('transport', 'standalone-transport-retry', 'Retry, Backoff & Timeout'),
    },
    {
      id: 'demo-transport-stream',
      title: 'POST SSE & NDJSON Streaming (@pallattu/transport)',
      subtitle: 'Stream SSE over POST with Last-Event-ID resume, NDJSON chunks, and micro-batched sink delivery',
      kind: 'Demo',
      keywords: 'transport sse ndjson streaming Last-Event-ID connectStreamToSink',
      onSelect: () => activateExamplePage('transport', 'standalone-transport-stream', 'POST SSE & NDJSON Streams'),
    },
    {
      id: 'demo-ingest-wizard',
      title: 'Import Wizard UI (@pallattu/ingest)',
      subtitle: 'Upload CSV/TSV/XLSX, auto-map columns, fix validation errors inline, export failed CSV, and retry rejections',
      kind: 'Demo',
      keywords: 'ingest wizard csv xlsx mapping validation batch commit Ingest PallattuIngest',
      onSelect: () => activateExamplePage('ingest', 'standalone-ingest-wizard', 'Import Wizard UI'),
    },
    {
      id: 'demo-ingest-headless',
      title: 'Headless Ingestion Pipeline (@pallattu/ingest)',
      subtitle: 'Compose parseDelimitedText, autoMapColumns, validateIngestRows, and exportFailedRowsCsv',
      kind: 'Demo',
      keywords: 'ingest headless parseDelimitedText autoMapColumns validateIngestRows exportFailedRowsCsv',
      onSelect: () => activateExamplePage('ingest', 'standalone-ingest-headless', 'Headless Pipeline'),
    },
    {
      id: 'demo-ingest-wc',
      title: '<pallattu-ingest> Web Component (@pallattu/ingest)',
      subtitle: 'Declarative JSON schema slot, theme/dir attributes, and pi-* custom DOM events',
      kind: 'Demo',
      keywords: 'pallattu-ingest IngestElement registerIngestElement web component',
      onSelect: () => activateExamplePage('ingest', 'standalone-ingest-wc', '<pallattu-ingest> Element'),
    },
    {
      id: 'demo-schedule-view',
      title: 'Interactive Gantt & Resource Timeline (@pallattu/schedule)',
      subtitle: 'Virtualized rows, pointer drag/resize with cascade, CPM critical path, conflicts, and undo/redo',
      kind: 'Demo',
      keywords: 'schedule gantt timeline Schedule PallattuSchedule computeCriticalPath cascadeTaskMove',
      onSelect: () => activateExamplePage('schedule', 'standalone-schedule-view', 'Gantt & Resource Timeline'),
    },
    {
      id: 'demo-schedule-wc',
      title: '<pallattu-schedule> Web Component (@pallattu/schedule)',
      subtitle: 'Declarative schedule attributes, reconnect state restoration, and ps-* custom DOM events',
      kind: 'Demo',
      keywords: 'pallattu-schedule ScheduleElement registerScheduleElement web component',
      onSelect: () => activateExamplePage('schedule', 'standalone-schedule-wc', '<pallattu-schedule> Element'),
    },
    {
      id: 'demo-flow-canvas',
      title: 'Visual Pipeline & Node Canvas (@pallattu/flow)',
      subtitle: 'Alignment guides, typed port snap, auto-layout, minimap, fullscreen, undo/redo & standalone SVG export',
      kind: 'Demo',
      keywords: 'flow graph dag Flow PallattuFlow autoLayoutFlowGraph canConnectPorts routeAllFlowEdges fullscreen',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-canvas', 'Visual Pipeline Canvas'),
    },
    {
      id: 'demo-flow-editor',
      title: 'Visual Flow Editor (@pallattu/flow/editor)',
      subtitle: 'Standalone shape/icon palette, live property inspector, bidirectional DSL sync, undo/redo & SVG export without Deck CSS',
      kind: 'Demo',
      keywords: 'flow editor FlowEditor PallattuFlowEditor pallattu-flow-editor palette inspector cardinality dsl bidirectional',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-editor', 'Visual Flow Editor'),
    },
    {
      id: 'demo-flow-er-editor',
      title: 'ER Schema Visual Editor (@pallattu/flow/editor)',
      subtitle: 'Edit entity fields, types, PK/FK/UK keys, and nullable flags visually with DSL, undo/redo, and SVG sync',
      kind: 'Demo',
      keywords: 'er visual editor fields primary key foreign key PK FK UK nullable entity schema FlowEditor PallattuFlowEditor',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-er-editor', 'ER Schema Visual Editor'),
    },
    {
      id: 'demo-flow-class-editor',
      title: 'UML Class Visual Editor (@pallattu/flow/editor)',
      subtitle: 'Add, reorder, and edit UML class attributes and methods visually without writing DSL',
      kind: 'Demo',
      keywords: 'class visual editor attributes methods visibility static parameters uml FlowEditor PallattuFlowEditor',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-class-editor', 'UML Class Visual Editor'),
    },
    {
      id: 'demo-flow-sequence-editor',
      title: 'Sequence Visual Editor (@pallattu/flow/editor)',
      subtitle: 'Manage sequence participants, kinds, messages, and arrow styles with inline reference validation',
      kind: 'Demo',
      keywords: 'sequence visual editor participants messages lifelines validation updateSequence FlowEditor PallattuFlowEditor',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-sequence-editor', 'Sequence Visual Editor'),
    },
    {
      id: 'demo-flow-shapes',
      title: 'Diagram Shapes & Edge Markers (@pallattu/flow)',
      subtitle: '8 node shapes, ER entity cards, edge line/marker styles, and group-aware auto-layout',
      kind: 'Demo',
      keywords: 'flow shapes diamond cylinder hexagon stadium circle entity markers lineStyle strokeWidth',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-shapes', 'Diagram Shapes & Edge Markers'),
    },
    {
      id: 'demo-flow-dsl-flowchart',
      title: 'Flowchart Diagram (Flow DSL & JSON)',
      subtitle: 'Two-way Flow DSL and JSON (FlowGraphConfig) editor for approval pipelines, diamonds, cylinders, and groups',
      kind: 'Demo',
      keywords: 'flow dsl json FlowGraphConfig parseFlowDsl serializeFlowDsl flowchart diamond cylinder hexagon',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-dsl-flowchart', 'Flowchart Diagram'),
    },
    {
      id: 'demo-flow-dsl-state',
      title: 'State Machine Diagram (Flow DSL & JSON)',
      subtitle: 'Cyclic order lifecycle with start/end terminals, state aliases, and Flow DSL / JSON tabs',
      kind: 'Demo',
      keywords: 'flow dsl json state machine terminal transitions cycle',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-dsl-state', 'State Machine Diagram'),
    },
    {
      id: 'demo-flow-dsl-er',
      title: 'ER Schema Diagram (Flow DSL & JSON)',
      subtitle: 'Entity cards with PK/FK/UK badges, nullable fields, crow-foot cardinality, and Flow DSL / JSON tabs',
      kind: 'Demo',
      keywords: 'flow dsl json er entity schema PK FK UK cardinality',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-dsl-er', 'ER Schema Diagram'),
    },
    {
      id: 'demo-flow-class',
      title: 'Class Diagram (Flow DSL & JSON)',
      subtitle: 'UML class cards with stereotypes, attributes, methods, and inheritance/realization/composition markers',
      kind: 'Demo',
      keywords: 'flow dsl json class uml stereotype methods attributes openTriangle openDiamond',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-class', 'Class Diagram'),
    },
    {
      id: 'demo-flow-architecture',
      title: 'System Architecture (Flow DSL & JSON)',
      subtitle: 'Container and service topology with technology subtitles, group framing, and Flow DSL / JSON tabs',
      kind: 'Demo',
      keywords: 'flow dsl json architecture system container subtitle group',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-architecture', 'System Architecture'),
    },
    {
      id: 'demo-flow-mindmap',
      title: 'Mindmap Tree (Flow DSL & JSON)',
      subtitle: 'Indented hierarchy parsing and branch layout with Flow DSL and JSON tabs',
      kind: 'Demo',
      keywords: 'flow dsl json mindmap tree hierarchy branches',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-mindmap', 'Mindmap Tree'),
    },
    {
      id: 'demo-flow-sequence',
      title: 'Sequence Diagram (Flow DSL & JSON)',
      subtitle: 'Participant lifelines, activation bars, alt/par/loop frames, and notes with Flow DSL and JSON tabs',
      kind: 'Demo',
      keywords: 'flow dsl json sequenceDiagram sequence lifeline activation frame alt par note',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-sequence', 'Sequence Diagram'),
    },
    {
      id: 'demo-flow-swimlane',
      title: 'Swimlane Process (Flow DSL & JSON)',
      subtitle: 'Cross-functional horizontal and vertical lanes with layoutMode swimlane and Flow DSL / JSON tabs',
      kind: 'Demo',
      keywords: 'flow dsl json swimlane lane process band layoutMode',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-swimlane', 'Swimlane Process'),
    },
    {
      id: 'demo-flow-orgchart',
      title: 'Org Chart (Flow DSL & JSON)',
      subtitle: 'Top-to-bottom reporting hierarchy with role subtitles and orthogonal connectors in Flow DSL and JSON',
      kind: 'Demo',
      keywords: 'flow dsl json orgchart org chart hierarchy reporting roles subtitles',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-orgchart', 'Org Chart'),
    },
    {
      id: 'demo-flow-gitgraph',
      title: 'Git Branch Graph (Flow DSL & JSON)',
      subtitle: 'Branch lanes, commits, merges, cherry-picks, release tags, and highlight/reverse markers in Flow DSL and JSON',
      kind: 'Demo',
      keywords: 'flow dsl json gitgraph git branch commit merge cherry-pick tag release',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-gitgraph', 'Git Branch Graph'),
    },
    {
      id: 'demo-flow-timeline',
      title: 'Timeline Roadmap (Flow DSL & JSON)',
      subtitle: 'Chronological phase sections, period milestones, and stacked deliverable cards in Flow DSL and JSON',
      kind: 'Demo',
      keywords: 'flow dsl json timeline roadmap milestone phases sections periods events',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-timeline', 'Timeline Roadmap'),
    },
    {
      id: 'demo-flow-journey',
      title: 'User Journey Map (Flow DSL & JSON)',
      subtitle: 'Stage sections, task scores (1-5), actor pills, and sentiment curve editable in Flow DSL and JSON',
      kind: 'Demo',
      keywords: 'flow dsl json journey map user experience actor sentiment score stages',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-journey', 'User Journey Map'),
    },
    {
      id: 'demo-flow-c4',
      title: 'C4 Architecture (Flow DSL & JSON)',
      subtitle: 'Persons, software systems, containers, databases, queues, boundaries, and relationships in Flow DSL and JSON',
      kind: 'Demo',
      keywords: 'flow dsl json c4 c4context c4container c4component system_boundary person container_db container_queue rel',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-c4', 'C4 Architecture'),
    },
    {
      id: 'demo-flow-deploy',
      title: 'Cloud & K8s Deploy Topology (Flow DSL & JSON)',
      subtitle: 'VPCs, regions, clusters, Kubernetes pods, WAF, load balancers, databases, caches, and icons in Flow DSL and JSON',
      kind: 'Demo',
      keywords: 'flow dsl json deploy infra topology cloud kubernetes k8s vpc region cluster pod cdn firewall gateway icon',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-deploy', 'Cloud & K8s Deploy'),
    },
    {
      id: 'demo-flow-packet',
      title: 'Packet Bit-Field Diagram (Flow DSL & JSON)',
      subtitle: 'RFC-style bit rulers, byte/word row offsets, TCP/binary header fields, and +width steps in Flow DSL and JSON',
      kind: 'Demo',
      keywords: 'flow dsl json packet packet-beta bit field protocol tcp header rfc bitsPerRow layoutPacketDiagram',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-packet', 'Packet Bit-Field'),
    },
    {
      id: 'demo-flow-bpmn',
      title: 'BPMN 2.0 Process Diagram (Flow DSL & JSON)',
      subtitle: 'Pools, swimlanes, start/intermediate/end event rings, XOR/AND/OR gateways, tasks, and message flows in Flow DSL and JSON',
      kind: 'Demo',
      keywords: 'flow dsl json bpmn pool lane start_event timer_event end_event xor_gateway and_gateway or_gateway message_flow',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-bpmn', 'BPMN 2.0 Process'),
    },
    {
      id: 'demo-flow-req',
      title: 'Requirement & Block Traceability (Flow DSL & JSON)',
      subtitle: 'Functional/security requirements, hardware blocks, test cases, and satisfies/verifies/derives links in Flow DSL and JSON',
      kind: 'Demo',
      keywords: 'flow dsl json req requirement requirementDiagram sysml block test_case satisfies verifies derives refines contains',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-req', 'Requirement & Block'),
    },
    {
      id: 'demo-flow-quadrant',
      title: 'Quadrant Priority Matrix (Flow DSL & JSON)',
      subtitle: '2x2 strategic grid with corner quadrant titles, axes, and normalized plotted items in Flow DSL and JSON',
      kind: 'Demo',
      keywords: 'flow dsl json quadrant quadrantChart matrix impact effort priority layoutQuadrantDiagram buildQuadrantSvgMarkup',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-quadrant', 'Quadrant Matrix'),
    },
    {
      id: 'demo-flow-usecase',
      title: 'UML Use-Case Diagram (Flow DSL & JSON)',
      subtitle: 'Actors, system boundaries, oval use cases, and uses/include/extend/generalization edges in Flow DSL and JSON',
      kind: 'Demo',
      keywords: 'flow dsl json usecase usecaseDiagram actor system include extend generalizes uses',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-usecase', 'UML Use-Case'),
    },
    {
      id: 'demo-flow-activity',
      title: 'UML Activity Diagram (Flow DSL & JSON)',
      subtitle: 'Initial/final control nodes, fork/join sync bars, decisions, send/accept signals, object flows, and partitions',
      kind: 'Demo',
      keywords: 'flow dsl json activity activityDiagram initial final flow_final fork join syncBar sendSignal acceptEvent partition object_flow',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-activity', 'UML Activity'),
    },
    {
      id: 'demo-flow-component',
      title: 'UML Component Diagram (Flow DSL & JSON)',
      subtitle: 'Component cards with border ports, lollipop/socket interface connectors, assemblies, artifacts, and subsystem frames',
      kind: 'Demo',
      keywords: 'flow dsl json component componentDiagram port interface provides requires assembly delegates depends lollipop socket subsystem',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-component', 'UML Component'),
    },
    {
      id: 'demo-flow-object',
      title: 'UML Object Diagram (Flow DSL & JSON)',
      subtitle: 'Underlined instance : Class cards, runtime attribute = value slot compartments, snapshot frames, and instance links',
      kind: 'Demo',
      keywords: 'flow dsl json object objectDiagram instance slots FlowObjectSlot snapshot link',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-object', 'UML Object'),
    },
    {
      id: 'demo-flow-package',
      title: 'UML Package Diagram (Flow DSL & JSON)',
      subtitle: 'Nested folder-tab package containers, visibility modifiers, and import/access/merge dependency edges',
      kind: 'Demo',
      keywords: 'flow dsl json package packageDiagram parentGroupId variant import access merge namespace',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-package', 'UML Package'),
    },
    {
      id: 'demo-flow-timing',
      title: 'UML Timing Diagram (Flow DSL & JSON)',
      subtitle: 'Stepped lifeline state waveforms over time with duration constraints and cross-lifeline event arrows',
      kind: 'Demo',
      keywords: 'flow dsl json timing timingDiagram FlowTimingDiagram layoutTimingDiagram lifeline waveform constraint',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-timing', 'UML Timing'),
    },
    {
      id: 'demo-flow-communication',
      title: 'UML Communication Diagram (Flow DSL & JSON)',
      subtitle: 'Collaborating object and actor nodes connected by numbered 1:/1.1: sequence call and return links',
      kind: 'Demo',
      keywords: 'flow dsl json communication communicationDiagram collaboration numbered messages call return',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-communication', 'UML Communication'),
    },
    {
      id: 'demo-flow-interaction',
      title: 'UML Interaction Overview Diagram (Flow DSL & JSON)',
      subtitle: 'Activity control flow combined with notched sd and ref inline interaction frames',
      kind: 'Demo',
      keywords: 'flow dsl json interaction interactionOverview interactionFrame interactionLines sd ref decision fork',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-interaction', 'UML Interaction Overview'),
    },
    {
      id: 'demo-flow-composite',
      title: 'UML Composite Structure Diagram (Flow DSL & JSON)',
      subtitle: 'Structured classifier containers, internal parts, square boundary ports, and assembly/delegation connectors',
      kind: 'Demo',
      keywords: 'flow dsl json composite compositeStructure classifier part port assembly delegate collaboration',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-composite', 'UML Composite Structure'),
    },
    {
      id: 'demo-flow-profile',
      title: 'UML Profile Diagram (Flow DSL & JSON)',
      subtitle: '<<metaclass>>, <<stereotype>> tagged-value attributes, and filled-triangle extension arrows',
      kind: 'Demo',
      keywords: 'flow dsl json profile profileDiagram metaclass stereotype filledTriangle extends enumeration',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-profile', 'UML Profile'),
    },
    {
      id: 'demo-flow-markdown',
      title: 'Markdown Embedding (@pallattu/flow/markdown)',
      subtitle: 'Render fenced pallattu-flow DSL and JSON code blocks as static SVGs or interactive Flow canvases, plus remark and markdown-it plugins',
      kind: 'Demo',
      keywords: 'flow markdown pallattu-flow pflow pallattu-flow-json renderFlowBlockToSvg renderFlowBlocks remarkFlow markdownItFlow',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-markdown', 'Markdown Embedding'),
    },
    {
      id: 'demo-flow-wc',
      title: '<pallattu-flow> Web Component (@pallattu/flow)',
      subtitle: 'Declarative flow canvas attributes, reconnect state restoration, and pf-* custom DOM events',
      kind: 'Demo',
      keywords: 'pallattu-flow FlowElement registerFlowElement web component',
      onSelect: () => activateExamplePage('flow', 'standalone-flow-wc', '<pallattu-flow> Element'),
    },
    {
      id: 'demo-query-builder',
      title: 'Visual Query & Rule Builder (@pallattu/query)',
      subtitle: 'Nested AND/OR/NOT rules, async pickers, compact chips, parameterized SQL & Table/Data adapters',
      kind: 'Demo',
      keywords: 'query filter rule builder Query PallattuQuery compileToSql toTableColumnFilters toDataFilterRules',
      onSelect: () => activateExamplePage('query', 'standalone-query-builder', 'Visual Rule Builder'),
    },
    {
      id: 'demo-query-wc',
      title: '<pallattu-query> Web Component (@pallattu/query)',
      subtitle: 'Declarative query builder attributes, reconnect state restoration, and pq-* custom DOM events',
      kind: 'Demo',
      keywords: 'pallattu-query QueryElement registerQueryElement web component',
      onSelect: () => activateExamplePage('query', 'standalone-query-wc', '<pallattu-query> Element'),
    },
    {
      id: 'demo-diff-viewer',
      title: 'Structured Diff & Approval Viewer (@pallattu/diff)',
      subtitle: 'Myers text diff, nested JSON diff, keyed table import deltas, and per-change Accept/Reject approvals',
      kind: 'Demo',
      keywords: 'diff compare myers approval Diff PallattuDiff diffTable diffJson diffText',
      onSelect: () => activateExamplePage('diff', 'standalone-diff-viewer', 'Import & Diff Viewer'),
    },
    {
      id: 'demo-diff-wc',
      title: '<pallattu-diff> Web Component (@pallattu/diff)',
      subtitle: 'Declarative diff viewer attributes, reconnect approval state preservation, and pdiff-* custom events',
      kind: 'Demo',
      keywords: 'pallattu-diff DiffElement registerDiffElement web component',
      onSelect: () => activateExamplePage('diff', 'standalone-diff-wc', '<pallattu-diff> Element'),
    },
    {
      id: 'demo-forms-wizard',
      title: 'Enterprise Forms & Multi-Step Wizard (@pallattu/forms)',
      subtitle: 'Conditional visibility, repeatable field arrays, localized currencies, async validators, and draft autosave',
      kind: 'Demo',
      keywords: 'forms wizard validation Form PallattuForm serializeFormDraft validateFormAsync',
      onSelect: () => activateExamplePage('forms', 'standalone-forms-wizard', 'Enterprise Onboarding Wizard'),
    },
    {
      id: 'demo-forms-wc',
      title: '<pallattu-form> Web Component (@pallattu/forms)',
      subtitle: 'SSR-safe custom form element preserving values and stepIndex across reconnect with pfm-* events',
      kind: 'Demo',
      keywords: 'pallattu-form FormElement registerFormElement web component',
      onSelect: () => activateExamplePage('forms', 'standalone-forms-wc', '<pallattu-form> Element'),
    },
    {
      id: 'demo-ui-tokens',
      title: 'Design Tokens & Theme Bridge (@pallattu/ui/tokens)',
      subtitle: 'Live WCAG 2.2 AA --pd-* palette bridge and createThemeCss() scoped stylesheet emitter',
      kind: 'Demo',
      keywords: 'ui tokens theme bridge createThemeCss mapHostPaletteToTokens injectUiStyles',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-tokens', 'Design Tokens'),
    },
    {
      id: 'demo-ui-stat-strip',
      title: 'KPI Stat Strip (@pallattu/ui/primitives)',
      subtitle: 'Responsive metric tiles with non-color trend icons and screen-reader delta text',
      kind: 'Demo',
      keywords: 'ui stat strip kpi metric renderStatStripHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-stat-strip', 'Stat Strip'),
    },
    {
      id: 'demo-ui-badge',
      title: 'Semantic Badges (@pallattu/ui/primitives)',
      subtitle: 'Subtle, solid, and outline status pills with optional dots and icons',
      kind: 'Demo',
      keywords: 'ui badge pill tag status renderBadgeHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-badge', 'Badges'),
    },
    {
      id: 'demo-ui-callout',
      title: 'Status Callouts (@pallattu/ui/primitives)',
      subtitle: 'Role-aware info, success, warning, and danger callout boxes with safe actions',
      kind: 'Demo',
      keywords: 'ui callout alert notice renderCalloutHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-callout', 'Callouts'),
    },
    {
      id: 'demo-ui-card-grid',
      title: 'Responsive Card Grid (@pallattu/ui/primitives)',
      subtitle: 'Structured cards with badges, description metadata, safe links, and actions',
      kind: 'Demo',
      keywords: 'ui card grid renderCardGridHtml renderCardHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-card-grid', 'Card Grid'),
    },
    {
      id: 'demo-ui-empty-state',
      title: 'Empty State (@pallattu/ui/primitives)',
      subtitle: 'Zero-data placeholder with accessible icon, CTA button, and secondary link',
      kind: 'Demo',
      keywords: 'ui empty state placeholder renderEmptyStateHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-empty-state', 'Empty State'),
    },
    {
      id: 'demo-ui-tabs',
      title: 'Accessible Tabs & <pallattu-tabs> (@pallattu/ui/tabs)',
      subtitle: 'Keyboard ArrowLeft/ArrowRight, Home/End, manual/automatic activation, and hidden="until-found" panels',
      kind: 'Demo',
      keywords: 'ui tabs Tabs pallattu-tabs renderTabsHtml enhanceTabs',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-tabs', 'Accessible Tabs'),
    },
    {
      id: 'demo-ui-accordion',
      title: 'Native <details> Accordion & <pallattu-accordion> (@pallattu/ui/accordion)',
      subtitle: 'Progressive <details>/<summary> accordion with Expand/Collapse All sync and exclusive mode',
      kind: 'Demo',
      keywords: 'ui accordion details summary Accordion pallattu-accordion renderAccordionHtml enhanceAccordion',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-accordion', 'Native Accordion'),
    },
    {
      id: 'demo-ui-stepper',
      title: 'Workflow Stepper & <pallattu-stepper> (@pallattu/ui/stepper)',
      subtitle: 'Horizontal and vertical step indicator with aria-current="step" and interactive progress callbacks',
      kind: 'Demo',
      keywords: 'ui stepper progress Stepper pallattu-stepper renderStepperHtml enhanceStepper',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-stepper', 'Workflow Stepper'),
    },
    {
      id: 'demo-ui-dialog',
      title: 'Modal Dialog & Slide-Over Drawer (@pallattu/ui/dialog)',
      subtitle: 'Native top-layer <dialog> modals and drawers with closedby light-dismiss fallback and returnValue reset',
      kind: 'Demo',
      keywords: 'ui dialog modal drawer Dialog pallattu-dialog renderDialogHtml enhanceDialog',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-dialog', 'Modal & Drawer'),
    },
    {
      id: 'demo-ui-menu',
      title: 'Popover Action Menu & <pallattu-menu> (@pallattu/ui/menu)',
      subtitle: 'commandfor toggle-popover menu with focusgroup keyboard nav, checkboxes, radio groups, and anchor positioning',
      kind: 'Demo',
      keywords: 'ui menu popover commandfor focusgroup Menu pallattu-menu renderMenuHtml enhanceMenu',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-menu', 'Action Menu'),
    },
    {
      id: 'demo-ui-toast',
      title: 'Toast Notification Region (@pallattu/ui/toast)',
      subtitle: 'Non-light-dismissing popover="manual" toasts with ariaNotify, timer pause on focus/hover, and undo actions',
      kind: 'Demo',
      keywords: 'ui toast notification region ToastRegion pallattu-toast renderToastRegionHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-toast', 'Toast Region'),
    },
    {
      id: 'demo-ui-kanban',
      title: 'Kanban & Status Board (@pallattu/ui/kanban)',
      subtitle: 'WIP-limited columns, drag-and-drop, single-pointer Move controls, keyboard Grab-Move-Drop, and undo/redo history',
      kind: 'Demo',
      keywords: 'ui kanban board status column wip drag drop keyboard undo Kanban pallattu-kanban renderKanbanHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-kanban', 'Kanban Board'),
    },
    {
      id: 'demo-ui-calendar',
      title: 'Calendar & Agenda View (@pallattu/ui/calendar)',
      subtitle: 'UTC-safe Month, Week, Day, and Agenda views with multi-day spans, keyboard cell navigation, and immutable rescheduling',
      kind: 'Demo',
      keywords: 'ui calendar month week day agenda schedule Calendar pallattu-calendar renderCalendarHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-calendar', 'Calendar & Agenda'),
    },
    {
      id: 'demo-ui-timeline',
      title: 'Activity & Audit Timeline (@pallattu/ui/timeline)',
      subtitle: 'Category-filterable, date-grouped timeline feeds with tone markers, metadata badges, and <pallattu-timeline>',
      kind: 'Demo',
      keywords: 'ui timeline audit activity feed Timeline pallattu-timeline renderTimelineHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-timeline', 'Activity Timeline'),
    },
    {
      id: 'demo-ui-command',
      title: 'Fuzzy Command Palette (@pallattu/ui/command)',
      subtitle: 'Native dialog combobox command palette with fuzzy matching, keyboard navigation, and <pallattu-command>',
      kind: 'Demo',
      keywords: 'ui command palette fuzzy search shortcut Command pallattu-command renderCommandHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-command', 'Command Palette'),
    },
    {
      id: 'demo-ui-split-pane',
      title: 'Resizable Split-Pane Workbench (@pallattu/ui/split-pane)',
      subtitle: 'Pointer and keyboard resizable split layouts with ARIA separator semantics and persisted ratios',
      kind: 'Demo',
      keywords: 'ui split pane workbench resize separator SplitPane pallattu-split-pane renderSplitPaneHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-split-pane', 'Split-Pane Workbench'),
    },
    {
      id: 'demo-ui-date-picker',
      title: 'Date & Date-Range Picker (@pallattu/ui/date-picker)',
      subtitle: 'UTC-safe single and range date picker with relative presets and keyboard grid navigation',
      kind: 'Demo',
      keywords: 'ui date picker range presets DatePicker pallattu-date-picker renderDatePickerHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-date-picker', 'Date Picker'),
    },
    {
      id: 'demo-ui-combobox',
      title: 'Virtualized Combobox & Multi-Select (@pallattu/ui/combobox)',
      subtitle: 'Virtualized 500-item combobox with tag chips, async search, and IME-safe keyboard selection',
      kind: 'Demo',
      keywords: 'ui combobox multiselect chips virtualized Combobox pallattu-combobox renderComboboxHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-combobox', 'Virtualized Combobox'),
    },
    {
      id: 'demo-ui-tree',
      title: 'Accessible Virtualized Tree Explorer (@pallattu/ui/tree)',
      subtitle: 'WAI-ARIA virtualized TreeView with ArrowRight/ArrowLeft branch navigation and Expand All',
      kind: 'Demo',
      keywords: 'ui tree explorer treeview virtualized Tree pallattu-tree renderTreeHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-tree', 'Tree Explorer'),
    },
    {
      id: 'demo-ui-skeleton',
      title: 'Loading Skeleton (@pallattu/ui/primitives)',
      subtitle: 'Reduced-motion text and card loading placeholders with aria-busy semantics',
      kind: 'Demo',
      keywords: 'ui skeleton loader shimmer renderSkeletonHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-skeleton', 'Skeleton'),
    },
    {
      id: 'demo-ui-progress',
      title: 'Progress Indicators (@pallattu/ui/primitives)',
      subtitle: 'Linear, indeterminate, and circular SVG progress bars with ARIA status attributes',
      kind: 'Demo',
      keywords: 'ui progress bar circular meter renderProgressHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-progress', 'Progress'),
    },
    {
      id: 'demo-ui-avatar',
      title: 'Avatar & Overflow Stack (@pallattu/ui/primitives)',
      subtitle: 'Initials and image avatars with status presence rings and +N overflow groups',
      kind: 'Demo',
      keywords: 'ui avatar group stack presence renderAvatarHtml renderAvatarGroupHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-avatar', 'Avatar'),
    },
    {
      id: 'demo-ui-switch',
      title: 'Accessible Toggle Switch (@pallattu/ui/primitives)',
      subtitle: 'Native checkbox switch control (Switch) with helper description and <pallattu-switch>',
      kind: 'Demo',
      keywords: 'ui switch toggle checkbox Switch pallattu-switch renderSwitchHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-switch', 'Switch'),
    },
    {
      id: 'demo-ui-description-list',
      title: 'Description List (@pallattu/ui/primitives)',
      subtitle: 'Multi-column semantic <dl> key-value lists with striped rows and monospace values',
      kind: 'Demo',
      keywords: 'ui description list dl dt dd metadata renderDescriptionListHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-description-list', 'Description List'),
    },
    {
      id: 'demo-ui-code-snippet',
      title: 'Copyable Code Snippet (@pallattu/ui/primitives)',
      subtitle: 'Inline and block monospace snippets with clipboard copy button and status announcement',
      kind: 'Demo',
      keywords: 'ui code snippet copy pre CodeSnippet pallattu-code-snippet renderCodeSnippetHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-code-snippet', 'Code Snippet'),
    },
    {
      id: 'demo-ui-popover',
      title: 'Anchored Popover (@pallattu/ui/popover)',
      subtitle: 'Viewport-clamped top-layer interactive popover and <pallattu-popover>',
      kind: 'Demo',
      keywords: 'ui popover anchor top-layer Popover pallattu-popover',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-popover', 'Popover'),
    },
    {
      id: 'demo-ui-tooltip',
      title: 'Tooltip & Toggletip (@pallattu/ui/popover)',
      subtitle: 'Hover/focus popover="hint" tooltips and click/Enter interactive toggletips',
      kind: 'Demo',
      keywords: 'ui tooltip toggletip hint Tooltip pallattu-tooltip',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-tooltip', 'Tooltip'),
    },
    {
      id: 'demo-ui-segmented',
      title: 'Segmented Control (@pallattu/ui/segmented)',
      subtitle: 'Single/multi segmented toggle bar with RTL Arrow navigation and <pallattu-segmented>',
      kind: 'Demo',
      keywords: 'ui segmented control toggle Segmented pallattu-segmented',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-segmented', 'Segmented Control'),
    },
    {
      id: 'demo-ui-chips',
      title: 'Filter Chips (@pallattu/ui/segmented)',
      subtitle: 'Selectable and dismissible filter chip bar with Clear All and <pallattu-chip-group>',
      kind: 'Demo',
      keywords: 'ui filter chips tags ChipGroup pallattu-chip-group',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-chips', 'Filter Chips'),
    },
    {
      id: 'demo-ui-breadcrumbs',
      title: 'Collapsible Breadcrumbs (@pallattu/ui/navigation)',
      subtitle: 'Auto-collapsing semantic breadcrumb trail with overflow expansion and <pallattu-breadcrumbs>',
      kind: 'Demo',
      keywords: 'ui breadcrumbs trail nav Breadcrumbs pallattu-breadcrumbs',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-breadcrumbs', 'Breadcrumbs'),
    },
    {
      id: 'demo-ui-pagination',
      title: 'Accessible Pagination (@pallattu/ui/navigation)',
      subtitle: 'Page-size-aware pagination bar with aria-current="page" and <pallattu-pagination>',
      kind: 'Demo',
      keywords: 'ui pagination pager pageSize Pagination pallattu-pagination',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-pagination', 'Pagination'),
    },
    {
      id: 'demo-ui-slider',
      title: 'Single & Dual-Thumb Range Slider (@pallattu/ui/slider)',
      subtitle: 'Synchronized native range inputs for scalar controls and min/max interval selection',
      kind: 'Demo',
      keywords: 'ui slider range dual thumb Slider pallattu-slider renderSliderHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-slider', 'Range Slider'),
    },
    {
      id: 'demo-ui-file-upload',
      title: 'File Upload Dropzone (@pallattu/ui/file-upload)',
      subtitle: 'Drag-and-drop queue with accept/size validation, progress bars, AbortController cancel, and retry',
      kind: 'Demo',
      keywords: 'ui file upload dropzone drag drop FileUpload pallattu-file-upload renderFileUploadHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-file-upload', 'File Upload Dropzone'),
    },
    {
      id: 'demo-ui-app-shell',
      title: 'Responsive App Shell (@pallattu/ui/app-shell)',
      subtitle: 'Skip link, sticky top bar, collapsible desktop rail, collapsible nav groups, and mobile drawer',
      kind: 'Demo',
      keywords: 'ui app shell sidebar drawer layout AppShell pallattu-app-shell renderAppShellHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-app-shell', 'Responsive App Shell'),
    },
    {
      id: 'demo-ui-banner',
      title: 'Announcement Banner (@pallattu/ui/primitives)',
      subtitle: 'Dismissible top announcement banners with restore action and <pallattu-banner>',
      kind: 'Demo',
      keywords: 'ui banner alert notice dismiss Banner pallattu-banner renderBannerHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-banner', 'Banner'),
    },
    {
      id: 'demo-ui-kbd',
      title: 'Keyboard Shortcut Keycaps (@pallattu/ui/primitives)',
      subtitle: 'Native semantic <kbd> key combinations across sizes with crisp borders',
      kind: 'Demo',
      keywords: 'ui kbd keyboard shortcut keycap renderKbdHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-kbd', 'Keyboard Shortcut'),
    },
    {
      id: 'demo-ui-divider',
      title: 'Horizontal & Vertical Divider (@pallattu/ui/primitives)',
      subtitle: 'ARIA separator lines supporting labeled horizontal sections and inline vertical bars',
      kind: 'Demo',
      keywords: 'ui divider separator rule renderDividerHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-divider', 'Divider'),
    },
    {
      id: 'demo-ui-carousel',
      title: 'Accessible Scroll-Snap Carousel (@pallattu/ui/carousel)',
      subtitle: 'CSS scroll-snap slide track with previous/next controls, 24px markers, and live status announcements',
      kind: 'Demo',
      keywords: 'ui carousel slides scroll snap Carousel pallattu-carousel renderCarouselHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-carousel', 'Accessible Carousel'),
    },
    {
      id: 'demo-ui-toolbar',
      title: 'Single-Tab-Stop Keyboard Toolbar (@pallattu/ui/toolbar)',
      subtitle: 'Grouped toggle, exclusive, and action controls with focusgroup and RTL roving-tabindex fallback',
      kind: 'Demo',
      keywords: 'ui toolbar focusgroup toggle formatting Toolbar pallattu-toolbar renderToolbarHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-toolbar', 'Keyboard Toolbar'),
    },
    {
      id: 'demo-ui-context-menu',
      title: 'Context Menu with Cursor & Button Triggers (@pallattu/ui/context-menu)',
      subtitle: 'Right-click cursor anchor and visible button sharing a top-layer popover menu',
      kind: 'Demo',
      keywords: 'ui context menu right click popover ContextMenu pallattu-context-menu renderContextMenuHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-context-menu', 'Context Menu'),
    },
    {
      id: 'demo-ui-rating',
      title: 'Read-Only & Half-Star Rating (@pallattu/ui/rating)',
      subtitle: 'Semantic meter score readout and interactive native range half-star picker',
      kind: 'Demo',
      keywords: 'ui star rating meter range half star Rating pallattu-rating renderRatingHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-rating', 'Star Rating'),
    },
    {
      id: 'demo-ui-otp',
      title: 'Single-Input SMS OTP Verification (@pallattu/ui/otp)',
      subtitle: 'Native one-time-code autofill field, numeric keypad hint, digit sanitization, and WebOTP lifecycle',
      kind: 'Demo',
      keywords: 'ui otp sms verification one-time-code OtpInput pallattu-otp-input renderOtpInputHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-otp', 'SMS OTP Input'),
    },
    {
      id: 'demo-ui-color-picker',
      title: 'WCAG Contrast Color Swatch Picker (@pallattu/ui/color-picker)',
      subtitle: 'Swatch radiogroup, synced hex input, native picker, and live AA contrast ratio badges',
      kind: 'Demo',
      keywords: 'ui color picker swatch hex contrast ColorPicker pallattu-color-picker renderColorPickerHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-color-picker', 'Color Swatch Picker'),
    },
    {
      id: 'demo-ui-transfer',
      title: 'Searchable Dual-List Transfer (@pallattu/ui/transfer)',
      subtitle: 'Side-by-side Available/Selected assignment panes with live search filters and batch moves',
      kind: 'Demo',
      keywords: 'ui transfer dual listbox shuttle Transfer pallattu-transfer renderTransferHtml',
      onSelect: () => activateExamplePage('ui', 'standalone-ui-transfer', 'Dual-List Transfer'),
    },
    {
      id: 'demo-reference-ops-app',
      title: 'Reference Operations App (Multi-Package Showcase)',
      subtitle: 'AppShell, Command, Query, Table, linked Charts, Ingest, and Export under shared --pd-* tokens',
      kind: 'Demo',
      keywords: 'reference operations app showcase multi-package appshell command query table charts ingest export cohesion',
      onSelect: () => activateExamplePage('ui', 'standalone-reference-ops-app', 'Reference Ops App'),
    },
    {
      id: 'demo-export-panel',
      title: 'Accessible Export Panel (@pallattu/export)',
      subtitle: 'Instant .pptx / .pdf downloads, print HTML preview, and cancellable server export jobs',
      kind: 'Demo',
      keywords: 'export pptx pdf print Export PallattuExport downloadPptx downloadPdfAsync',
      onSelect: () => activateExamplePage('export', 'standalone-export-panel', 'Export Controls UI'),
    },
    {
      id: 'demo-export-adapter',
      title: 'Dashboard Snapshot Adapter (@pallattu/export)',
      subtitle: 'Translate dashboard widgets and filters by grid reading order into ExportDocument',
      kind: 'Demo',
      keywords: 'export deck adapter buildExportDocumentFromDeckSnapshot snapshot',
      onSelect: () => activateExamplePage('export', 'standalone-export-deck-adapter', 'Deck Snapshot Adapter'),
    },
    {
      id: 'demo-export-wc',
      title: '<pallattu-export> Web Component (@pallattu/export)',
      subtitle: 'Declarative ExportDocument slot, format attributes, and pe-export-* DOM events',
      kind: 'Demo',
      keywords: 'pallattu-export ExportElement registerExportElement web component',
      onSelect: () => activateExamplePage('export', 'standalone-export-wc', '<pallattu-export> Element'),
    },
    {
      id: 'demo-export-native-chart',
      title: 'Native Editable PPTX Charts & Unicode PDF (@pallattu/export)',
      subtitle: 'OpenXML <c:chart> with embedded .xlsx workbooks and TrueType .ttf Unicode PDF font subsetting',
      kind: 'Demo',
      keywords: 'export pptx chart xlsx openxml pdf ttf unicode subset ExportChartBlock',
      onSelect: () => activateExamplePage('export', 'standalone-export-native-chart', 'Native PPTX Chart & Unicode PDF'),
    },
    {
      id: 'demo-layout',
      title: 'Standalone Layout Grid (@pallattu/layout)',
      subtitle: '12-column collision/compaction math with Pointer Events drag & resize',
      kind: 'Demo',
      keywords: 'layout grid pointer drag resize collision compaction',
      onSelect: () => activateTab('layout'),
    },
  ];

  for (const page of DOC_PAGES) {
    entries.push({
      id: `doc-${page.id}`,
      title: page.title,
      subtitle: page.summary,
      kind: 'Doc',
      keywords: `${page.category} ${page.keywords.join(' ')}`,
      onSelect: () => activateDoc(page.id),
    });
    for (const sec of page.sections) {
      for (const api of sec.apiRows ?? []) {
        entries.push({
          id: `api-${page.id}-${sec.id}-${api.name}`,
          title: api.name,
          subtitle: `${page.title}: ${api.description}`,
          kind: 'API',
          keywords: `${api.type} ${api.description} ${page.id} ${page.parentTitle ?? ''}`,
          onSelect: () => activateDoc(page.id, sec.id),
        });
      }
    }
  }

  initQuickSearch({
    dialog: qsDialog,
    input: qsInput,
    list: qsList,
    triggerBtn: qsTrigger,
    entries,
  });
}

productNavButtons.forEach((btn) => {
  const product = btn.dataset.productNav ?? '';
  const dedicatedUrl = getDedicatedProductDomainUrl(product);
  if (dedicatedUrl) {
    btn.dataset.dedicatedUrl = dedicatedUrl;
    btn.title = `Open ${dedicatedUrl}`;
  }
  btn.addEventListener('auxclick', (ev) => {
    if (ev.button !== 1) return;
    const url = getDedicatedProductDomainUrl(product);
    if (!url) return;
    ev.preventDefault();
    window.open(url, '_blank', 'noopener');
  });
});

tabButtons.forEach((btn) => {
  btn.addEventListener('click', (ev) => {
    const targetTab = btn.dataset.tab!;
    if (btn.hasAttribute('data-product-nav')) {
      const dedicatedUrl = getDedicatedProductDomainUrl(targetTab);
      if (dedicatedUrl) {
        if (ev.metaKey || ev.ctrlKey) {
          window.open(dedicatedUrl, '_blank', 'noopener');
        } else {
          window.location.href = dedicatedUrl;
        }
        return;
      }
    }
    activateTab(targetTab);
  });
});

// Sidebar sub-item links open a dedicated full-width page for that single example
jumpButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tabJump!;
    const targetId = btn.dataset.scrollTarget;
    if (targetId) {
      activateExamplePage(tab, targetId, btn.textContent?.trim());
    } else {
      activateTab(tab);
    }
  });
});

// Sidebar Studio template pages open as dedicated subpages (hiding the landing hero)
templateJumpButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const tpl = btn.dataset.templateJump ?? 'default';
    activateStudioTemplatePage(tpl);
  });
});

// Sidebar collapse (desktop) & slide-over drawer (mobile)
sidebarToggleBtn?.addEventListener('click', () => {
  const isMobile = window.matchMedia('(max-width: 900px)').matches;
  if (isMobile) {
    const open = document.body.classList.toggle('sidebar-mobile-open');
    sidebarToggleBtn.setAttribute('aria-expanded', String(open));
  } else {
    const collapsed = document.body.classList.toggle('sidebar-collapsed');
    sidebarToggleBtn.setAttribute('aria-expanded', String(!collapsed));
    // Trigger resize so responsive charts/tables reflow cleanly into the wider canvas
    setTimeout(() => window.dispatchEvent(new Event('resize')), 220);
  }
});

sidebarBackdrop?.addEventListener('click', closeMobileSidebar);

// Home hero 8.0% Return Rate spotlight -> one-click Explain drawer
document.querySelectorAll<HTMLElement>('[data-home-explain-8pct="true"]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activateStudioTemplatePage('explain-number');
    deck.explainWidgetMetric('explain-kpi-8pct', { triggerEl: btn });
  });
});

// Sidebar product overview buttons & shortcuts
productHomeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    activateTab(btn.dataset.productHome!);
  });
});

docShortcutButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    activateDoc(btn.dataset.docShortcut!);
  });
});

topDocButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    activateDoc(btn.dataset.topDoc!);
  });
});

const productsTrigger = document.getElementById('btn-products-menu') as HTMLButtonElement | null;
const productsMenu = document.getElementById('products-dropdown-menu');
const docsTrigger = document.getElementById('btn-docs-menu') as HTMLButtonElement | null;
const docsMenu = document.getElementById('docs-dropdown-menu');
if (productsTrigger && productsMenu && docsTrigger && docsMenu) {
  initNavDropdowns([
    { trigger: productsTrigger, menu: productsMenu },
    { trigger: docsTrigger, menu: docsMenu },
  ]);
}

document.querySelectorAll<HTMLElement>('[data-hero-doc]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activateDoc(btn.dataset.heroDoc!);
  });
});

document.querySelectorAll<HTMLElement>('[data-hero-template]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activateStudioTemplatePage(btn.dataset.heroTemplate!);
  });
});

document.querySelectorAll<HTMLElement>('[data-hero-scroll]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.heroScroll!;
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
});

// Home hero CTAs, product cards, and brand logo navigation
document.querySelectorAll<HTMLElement>('[data-home-action]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const action = btn.dataset.homeAction;
    if (action === 'studio') {
      activateTab('studio');
      document.getElementById('studio-live-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (action === 'table') {
      activateTab('table');
      window.scrollTo({ top: 0 });
    } else if (action === 'charts') {
      activateTab('charts');
      window.scrollTo({ top: 0 });
    } else if (action === 'docs') {
      activateDoc('getting-started');
    } else if (action === 'theme-builder') {
      activateDoc('theming-api');
    }
  });
});

document.querySelector<HTMLAnchorElement>('.brand')?.addEventListener('click', (ev) => {
  ev.preventDefault();
  if (window.location.hash && !window.location.hash.startsWith('#deck=')) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  activateTab('studio');
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

document.getElementById('btn-start-here')?.addEventListener('click', () => {
  if (window.location.hash && !window.location.hash.startsWith('#deck=')) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  activateTab('studio');
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

startHereController = initStartHere({
  onNavigateProduct: (product) => {
    activateTab(product);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  onOpenDoc: (docId) => activateDoc(docId),
});

attachDemoCodeDrawers();
placeInstallPillInBody(installPillWrapEl, activeProduct);
