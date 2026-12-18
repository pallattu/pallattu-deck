# Pallattu Recipes

Copy-pasteable recipes for common production workflows across `@pallattu/table`, `@pallattu/charts`, `@pallattu/deck`, and `@pallattu/react`. Every symbol and option below matches the `v1.6.0` TypeScript declarations.

- [1. Editable Admin Table with Validation, Optimistic Rollback, and `.xlsx` Export (React)](#1-editable-admin-table-with-validation-optimistic-rollback-and-xlsx-export-react)
- [2. User-Customizable SaaS Dashboards Saved as JSON to Your Backend](#2-user-customizable-saas-dashboards-saved-as-json-to-your-backend)
- [3. 100K-Row Server-Side Filtered, Sorted, and Grouped Remote Table](#3-100k-row-server-side-filtered-sorted-and-grouped-remote-table)
- [4. Interactive Pivot Table with Saved Views and Linked Range Chart](#4-interactive-pivot-table-with-saved-views-and-linked-range-chart)
- [5. Resilient Remote Table, Async Deck Queries, and Live SSE Telemetry with `@pallattu/transport`](#5-resilient-remote-table-async-deck-queries-and-live-sse-telemetry-with-pallattutransport)
- [6. Client-side CSV/XLSX import wizard with schema validation, failed-row export, and chunked upload using `@pallattu/ingest`](#6-client-side-csvxlsx-import-wizard-with-schema-validation-failed-row-export-and-chunked-upload-using-pallattuingest)
- [7. Instant PPTX, PDF, and Print HTML export using `@pallattu/export`](#7-instant-pptx-pdf-and-print-html-export-using-pallattuexport)
- [8. Zero-Dependency Node.js Server-Side PPTX & PDF Generation (`@pallattu/export`)](#8-zero-dependency-nodejs-server-side-pptx--pdf-generation-pallattuexport)
- [9. Reusable Templates, Existing `.pptx` Filling & Scheduled Host Workers](#9-reusable-templates-existing-pptx-filling--scheduled-host-workers)
- [10. Filter Popovers, Header Menus & Rich Cell Editors with Value Parsers](#10-filter-popovers-header-menus--rich-cell-editors-with-value-parsers)
- [11. Full-Row Edit, Inline CRUD, Workspace Panels, Sparklines & Streaming](#11-full-row-edit-inline-crud-workspace-panels-sparklines--streaming)
- [14. Interactive Gantt & Resource Timeline (`@pallattu/schedule`)](#14-interactive-gantt--resource-timeline-pallattuschedule)
- [15. Visual Pipeline & Node Flow Canvas (`@pallattu/flow`)](#15-visual-pipeline--node-flow-canvas-pallattuflow)
- [16. Visual Query Builder, Parameterized SQL & Table Sync (`@pallattu/query`)](#16-visual-query-builder-parameterized-sql--table-sync-pallattuquery)
- [17. Import Change Review & Structured Approval Diffs (`@pallattu/diff`)](#17-import-change-review--structured-approval-diffs-pallattudiff)
- [18. Multi-Step Onboarding Wizard & Draft Persistence (`@pallattu/forms`)](#18-multi-step-onboarding-wizard--draft-persistence-pallattuforms)
- [20. Single-Chart Subpath Bundle (`@pallattu/charts/pie` + `PallattuChartCore`)](#20-single-chart-subpath-bundle-pallattuchartspie--pallattuchartcore)

---

## 1. Editable Admin Table with Validation, Optimistic Rollback, and `.xlsx` Export (React)

Install only what this screen needs:

```bash
npm install @pallattu/table @pallattu/react
```

Use `editable`, `editMode: 'immediate'`, per-column `validate`, and `onBeforeEditCommit`. Returning `false` (or throwing) from `onBeforeEditCommit` rolls the cell back automatically and surfaces a built-in Retry banner. Calling `downloadXlsx()` exports typed dates, currency, and totals without third-party dependencies.

```tsx
import { useRef, useState } from 'react';
import { PallattuTableView } from '@pallattu/react/table';
import type { PallattuTable, TableCellChange, TableRow } from '@pallattu/table';

interface OrderRow extends TableRow {
  id: string;
  account: string;
  status: 'Active' | 'Paused';
  budget: number;
}

export function OrdersAdminTable({ initialRows }: { initialRows: OrderRow[] }) {
  const tableRef = useRef<PallattuTable | null>(null);
  const [rows, setRows] = useState<OrderRow[]>(initialRows);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function commitChanges(changes: TableCellChange[]): Promise<boolean> {
    setSaveError(null);
    const res = await fetch('/api/orders/bulk-update', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        updates: changes.map((c) => ({
          id: c.rowKey,
          field: c.columnKey,
          value: c.nextValue,
        })),
      }),
    });

    if (!res.ok) {
      // Returning false triggers automatic rollback + inline Retry button in the grid.
      setSaveError(`Save rejected (${res.status}). Fix or click Retry in the grid.`);
      return false;
    }
    return true;
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ color: '#b91c1c', fontSize: 13 }}>{saveError ?? ''}</span>
        <button
          type="button"
          onClick={() => tableRef.current?.downloadXlsx('orders-export.xlsx', { includeTotals: true })}
        >
          Export XLSX
        </button>
      </div>

      <div style={{ height: 420 }}>
        <PallattuTableView
          ref={tableRef}
          rows={rows}
          rowKey="id"
          searchable
          columnFilters
          editable
          editMode="immediate"
          pinnedTotals
          columns={[
            { key: 'id', label: 'Order ID', width: 110, pinned: 'left' },
            { key: 'account', label: 'Account', width: 180 },
            {
              key: 'status',
              label: 'Status',
              width: 130,
              editable: true,
              editor: 'select',
              editorOptions: ['Active', 'Paused'],
            },
            {
              key: 'budget',
              label: 'Budget',
              width: 150,
              align: 'right',
              valueFormat: 'currency',
              aggFunc: 'sum',
              editable: true,
              editor: 'number',
              validate: (value) => {
                const n = Number(value);
                if (!Number.isFinite(n) || n < 0) return 'Budget must be 0 or greater.';
                return null;
              },
            },
          ]}
          onBeforeEditCommit={commitChanges}
          onCellEdit={(changes) => {
            setRows((prev) =>
              prev.map((row) => {
                const match = changes.find((c) => c.rowKey === row.id);
                return match ? ({ ...row, [match.columnKey]: match.nextValue } as OrderRow) : row;
              })
            );
          }}
        />
      </div>
    </div>
  );
}
```

---

## 2. User-Customizable SaaS Dashboards Saved as JSON to Your Backend

Install Studio (plus `@pallattu/react` if using React):

```bash
npm install @pallattu/deck
```

Persist only the validated JSON configuration (`serializeDeckConfig` / `parseDeckConfig`), and supply tenant data from your backend via `datasets` or `asyncSources`. Note that JSON serialization preserves strings, finite numbers, booleans, null, plain objects, and arrays; keep custom formatters declarative (`valueFormat`) so saved dashboards reopen cleanly across sessions.

```ts
import {
  PallattuDeck,
  createDefaultConfig,
  parseDeckConfig,
  serializeDeckConfig,
  type DeckConfig,
} from '@pallattu/deck';
import '@pallattu/deck/style.css';

export async function mountTenantDashboard(
  container: HTMLElement,
  dashboardId: string,
  canEdit: boolean
): Promise<PallattuDeck> {
  const [configRes, dataRes] = await Promise.all([
    fetch(`/api/dashboards/${encodeURIComponent(dashboardId)}`),
    fetch('/api/analytics/sales-rows'),
  ]);

  const initialConfig: DeckConfig = configRes.ok
    ? parseDeckConfig(await configRes.text())
    : createDefaultConfig({
        id: dashboardId,
        title: 'Sales Overview',
        widgets: [
          {
            id: 'kpi-rev',
            type: 'kpi',
            title: 'Total Revenue',
            position: { x: 0, y: 0, w: 4, h: 2 },
            query: {
              datasetId: 'sales',
              aggregations: [{ field: 'revenue', op: 'sum', as: 'totalRevenue' }],
            },
            options: { yField: 'totalRevenue', valueFormat: 'currency' },
          },
          {
            id: 'chart-region',
            type: 'chart',
            title: 'Revenue by Region',
            position: { x: 4, y: 0, w: 8, h: 4 },
            query: {
              datasetId: 'sales',
              groupBy: ['region'],
              aggregations: [{ field: 'revenue', op: 'sum', as: 'revenue' }],
            },
            options: { chartType: 'bar', xField: 'region', yField: 'revenue', valueFormat: 'currency' },
          },
        ],
      });

  const salesRows = (await dataRes.json()) as Record<string, unknown>[];

  const deck = new PallattuDeck({
    config: initialConfig,
    datasets: [{ id: 'sales', rows: salesRows }],
    capabilities: {
      // Capability flags control UI affordances only; always enforce permissions on the server.
      allowEdit: canEdit,
      allowExport: true,
      allowShare: false,
    },
    onSave: async (nextConfig, { revision }) => {
      const res = await fetch(`/api/dashboards/${encodeURIComponent(dashboardId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          revision,
          configJson: serializeDeckConfig(nextConfig),
        }),
      });

      if (res.status === 409) {
        return { conflict: true };
      }
      if (!res.ok) {
        throw new Error(`Save failed with status ${res.status}`);
      }
      const saved = (await res.json()) as { revision: number };
      return { revision: saved.revision };
    },
  });

  return deck.mount(container);
}
```

---

## 3. 100K-Row Server-Side Filtered, Sorted, and Grouped Remote Table

Install only `@pallattu/table`:

```bash
npm install @pallattu/table
```

Implement `TableRemoteRowSource.getRows(request)` to forward viewport windows, sorts, column filters, search queries, and `AbortSignal` directly to your API. Use `getSelectionDescriptor()` when running bulk actions so "Select all matching" works across unloaded pages without downloading 100,000 rows to the browser.

```ts
import {
  PallattuTable,
  type TableRemoteBlockRequest,
  type TableRemoteBlockResult,
} from '@pallattu/table';

export function mountRemoteAuditTable(container: HTMLElement): {
  table: PallattuTable;
  runBulkArchive: () => Promise<void>;
} {
  const table = new PallattuTable(container, {
    rows: [],
    rowKey: 'id',
    searchable: true,
    columnFilters: true,
    selectable: true,
    pinnedTotals: true,
    columns: [
      { key: 'id', label: 'Event ID', width: 120, pinned: 'left' },
      { key: 'account', label: 'Account', width: 180, filterType: 'text' },
      { key: 'region', label: 'Region', width: 120, filterType: 'set' },
      { key: 'amount', label: 'Amount', width: 140, align: 'right', valueFormat: 'currency', aggFunc: 'sum' },
      { key: 'createdAt', label: 'Created', width: 150, filterType: 'date' },
    ],
    remoteRowSource: {
      blockSize: 100,
      maxCachedBlocks: 12,
      getRows: async (request: TableRemoteBlockRequest): Promise<TableRemoteBlockResult> => {
        const res = await fetch('/api/audit-events/query', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: request.signal,
          body: JSON.stringify({
            startRow: request.startRow,
            endRow: request.endRow,
            sorts: request.sorts,
            searchQuery: request.searchQuery,
            columnFilters: request.columnFilters,
            filterExpression: request.filterExpression ?? null,
            groupKeys: request.groupKeys ?? [],
            groupPath: request.groupPath ?? [],
            measures: [{ field: 'amount', aggFunc: 'sum' }],
          }),
        });

        if (!res.ok) {
          throw new Error(`Remote query failed (${res.status})`);
        }
        return (await res.json()) as TableRemoteBlockResult;
      },
    },
  });

  async function runBulkArchive(): Promise<void> {
    const descriptor = table.getSelectionDescriptor();
    if (descriptor.selectedCount === 0) return;

    // Sends either explicit row keys or query + excludedRowKeys for allMatching selections.
    await fetch('/api/audit-events/bulk-archive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(descriptor),
    });
    await table.refreshRemote();
  }

  return { table, runBulkArchive };
}
```

---

## 4. Interactive Pivot Table with Saved Views and Linked Range Chart

Install `@pallattu/table` and `@pallattu/charts` (neither imports the other):

```bash
npm install @pallattu/table @pallattu/charts
```

Enable `pivotable: true` on `PallattuTable`, persist full `TableState` (including active `pivot`, sorts, filters, and column order) via `getState()` / `setState()`, and connect selected cells to a live chart with `createRangeChartAdapter()`.

```ts
import { PallattuTable, type TableState } from '@pallattu/table';
import { createRangeChartAdapter, type PallattuChartCore } from '@pallattu/charts/core';
import { createChart, cartesianChartRenderers } from '@pallattu/charts/cartesian';

const VIEW_STORAGE_KEY = 'pallattu-pivot-named-views';

export function mountPivotAndRangeChart(
  tableHost: HTMLElement,
  chartHost: HTMLElement,
  rows: Record<string, unknown>[]
) {
  let chart: PallattuChartCore | null = null;
  let rangeAdapter: ReturnType<typeof createRangeChartAdapter> | null = null;

  const table = new PallattuTable(tableHost, {
    rows,
    rowKey: 'id',
    searchable: true,
    columnFilters: true,
    pivotable: true,
    pivot: {
      enabled: true,
      rowFields: ['region'],
      columnFields: ['quarter'],
      values: [{ field: 'revenue', aggFunc: 'sum', label: 'Revenue' }],
      showRowTotals: true,
      showGrandTotals: true,
    },
    onCellSelectionChange: () => {
      // Automatically refreshes the linked chart when selected cells or edits change.
      rangeAdapter?.refresh();
    },
  });

  rangeAdapter = createRangeChartAdapter({
    chartType: 'bar',
    mode: 'linked',
    getRangeData: () => table.getSelectedRangeData(),
    onOptions: (options) => {
      if (!chart) {
        chart = createChart(chartHost, options, { renderers: cartesianChartRenderers });
      } else {
        chart.update(options);
      }
    },
  });

  function saveNamedView(name: string): void {
    const existing = JSON.parse(localStorage.getItem(VIEW_STORAGE_KEY) ?? '{}') as Record<string, TableState>;
    existing[name] = table.getState();
    localStorage.setItem(VIEW_STORAGE_KEY, JSON.stringify(existing));
  }

  function loadNamedView(name: string): boolean {
    const existing = JSON.parse(localStorage.getItem(VIEW_STORAGE_KEY) ?? '{}') as Record<string, TableState>;
    const saved = existing[name];
    if (!saved) return false;
    table.setState(saved);
    return true;
  }

  return {
    table,
    rangeAdapter,
    saveNamedView,
    loadNamedView,
    destroy: () => {
      chart?.destroy();
      table.destroy();
    },
  };
}
```

---

## 5. Resilient Remote Table, Async Deck Queries, and Live SSE Telemetry with `@pallattu/transport`

Install `@pallattu/transport` alongside any product package you use:

```bash
npm install @pallattu/transport @pallattu/table @pallattu/charts @pallattu/deck
```

Use `createTransport()` with `createTransportCache()` to build one shared `fetch`-compatible pipeline with base URL resolution, fresh per-request host auth headers, TTL + stale-while-revalidate caching, in-flight deduplication, concurrency limits, retries with `Retry-After`, and timeouts. Then pass it into `createHttpRemoteRowSource()`, `createHttpAsyncQueryAdapter()`, and `connectStreamToSink()` with `streamSse()`.

```ts
import { createLineChart } from '@pallattu/charts/cartesian';
import { PallattuDeck, createDefaultConfig } from '@pallattu/deck';
import { PallattuTable } from '@pallattu/table';
import {
  connectStreamToSink,
  createHttpAsyncQueryAdapter,
  createHttpRemoteRowSource,
  createTransport,
  createTransportCache,
  streamSse,
} from '@pallattu/transport';

export function mountConnectedAnalytics(
  hosts: { tableEl: HTMLElement; chartEl: HTMLElement; deckEl: HTMLElement },
  getToken: () => string
) {
  const cache = createTransportCache({
    ttlMs: 30_000,
    staleWhileRevalidateMs: 60_000,
    maxEntries: 100,
  });

  const apiFetch = createTransport({
    baseUrl: 'https://api.example.com/v1',
    headers: () => ({ Authorization: `Bearer ${getToken()}` }),
    cache,
    dedupe: true,
    concurrency: { maxConcurrent: 6, maxQueue: 64 },
    retry: { maxRetries: 2, baseDelayMs: 250 },
    timeoutMs: 10_000,
  });

  // 1. Remote virtualized Table
  const table = new PallattuTable(hosts.tableEl, {
    columns: [
      { key: 'id', label: 'Order ID', width: 120, pinned: 'left' },
      { key: 'region', label: 'Region', width: 120 },
      { key: 'revenue', label: 'Revenue', width: 140, valueFormat: 'currency' },
    ],
    remoteRowSource: createHttpRemoteRowSource({
      url: '/orders/blocks',
      fetch: apiFetch,
      blockSize: 100,
      maxCachedBlocks: 20,
    }),
  });

  // 2. Async Studio data source
  const deck = new PallattuDeck({
    config: createDefaultConfig({ id: 'live-ops', title: 'Live Operations' }),
    asyncSources: [
      {
        id: 'orders',
        query: createHttpAsyncQueryAdapter({
          url: '/analytics/query',
          fetch: apiFetch,
        }),
      },
    ],
  }).mount(hosts.deckEl);

  // 3. POST SSE telemetry stream micro-batched into a live chart
  const chart = createLineChart(hosts.chartEl, {
    xField: 'ts',
    yField: 'throughput',
    streaming: { maxPoints: 300, viewportPolicy: 'follow', keyField: 'ts' },
    data: [],
  });

  const subscription = connectStreamToSink(
    (signal) =>
      streamSse<{ ts: string; throughput: number }>(apiFetch, '/telemetry/sse', {
        method: 'POST',
        body: { stream: 'orders-throughput' },
        signal,
        parseData: (raw) => JSON.parse(raw) as { ts: string; throughput: number },
        heartbeatTimeoutMs: 15_000,
        reconnect: { maxRetries: 5 },
      }),
    {
      batchWindowMs: 100,
      maxBatchSize: 50,
      onBatch: (events) => chart.appendPoints(events.map((ev) => ev.data)),
      onError: (err) => console.error('Telemetry stream failed:', err),
    }
  );

  return {
    destroy: () => {
      subscription.stop();
      chart.destroy();
      table.destroy();
      deck.destroy();
    },
  };
}
```

## 6. Client-side CSV/XLSX import wizard with schema validation, failed-row export, and chunked upload using `@pallattu/ingest`

Embed `PallattuIngest` to let end users upload CSV, TSV, or multi-sheet `.xlsx` files, adjust column mappings, fix invalid cells inline, download formula-safe error CSVs, and commit validated rows over `@pallattu/transport`:

```ts
import { PallattuIngest, registerPallattuIngestElement, type IngestSchema } from '@pallattu/ingest';
import { createTransport, fetchJson } from '@pallattu/transport';

const apiFetch = createTransport({
  baseUrl: 'https://api.example.com/v1',
  retry: { maxRetries: 2, baseDelayMs: 250 },
  timeoutMs: 15_000,
});

const ordersSchema: IngestSchema = {
  fields: [
    { key: 'orderId', label: 'Order ID', type: 'string', required: true, unique: true, aliases: ['Order #'] },
    { key: 'customer', label: 'Customer', type: 'string', required: true, aliases: ['Client'] },
    { key: 'amount', label: 'Amount', type: 'number', required: true, min: 0, aliases: ['Total ($)'] },
    { key: 'orderDate', label: 'Order Date', type: 'date', required: true, aliases: ['Date'] },
  ],
};

export function mountOrdersImporter(hostEl: HTMLElement) {
  const wizard = new PallattuIngest(hostEl, {
    schema: ordersSchema,
    batchSize: 200,
    maxConcurrent: 2,
    onCommit: async ({ rows, rowIndexes, signal }) =>
      fetchJson<{ acceptedRowIndexes?: number[]; rejectedRows?: Record<number, string> }>(
        apiFetch,
        '/orders/import',
        {
          method: 'POST',
          body: { rows, rowIndexes },
          signal,
        }
      ),
    onComplete: (result) => {
      console.log('Accepted rows:', result.acceptedRowIndexes.length);
    },
  });

  // Or register <pallattu-ingest> to use declaratively in HTML/React/Vue:
  registerPallattuIngestElement();

  return wizard;
}
```

---

## 7. Instant PPTX, PDF, and Print HTML export using `@pallattu/export`

Build an `ExportDocument` directly or translate a dashboard snapshot with `buildExportDocumentFromDeckSnapshot()`, then trigger instant PPTX or PDF downloads or mount the accessible `PallattuExport` UI / `<pallattu-export>` Web Component:

```ts
import {
  PallattuExport,
  buildExportDocumentFromDeckSnapshot,
  registerPallattuExportElement,
} from '@pallattu/export';
import { exportPptx } from '@pallattu/export/pptx';
import { buildExportPrintHtml, exportPdfAsync } from '@pallattu/export/pdf';

const doc = buildExportDocumentFromDeckSnapshot({
  title: 'Quarterly Revenue Review',
  activeFilters: [{ field: 'region', label: 'Region', value: 'North America' }],
  widgets: [
    {
      id: 'kpi-rev',
      title: 'Net Revenue',
      type: 'kpi',
      position: { x: 0, y: 0, w: 4, h: 2 },
      kpi: { value: '$4.2M', delta: '+14%', tone: 'positive' },
    },
    {
      id: 'tbl-regions',
      title: 'Regional Breakdown',
      type: 'table',
      position: { x: 0, y: 2, w: 12, h: 4 },
      table: {
        columns: [
          { key: 'region', label: 'Region' },
          { key: 'revenue', label: 'Revenue', align: 'right', format: 'currency' },
        ],
        rows: [
          { region: 'North America', revenue: 2400000 },
          { region: 'Europe', revenue: 1800000 },
        ],
        totalsRow: { region: 'Total', revenue: 4200000 },
      },
    },
  ],
});

// Headless generation in Browser or Node.js
const pptxArtifact = exportPptx(doc);
const pdfArtifact = await exportPdfAsync(doc);
const printHtml = buildExportPrintHtml(doc);
console.log(pptxArtifact.pageCount, pdfArtifact.pageCount, printHtml.length);

// Or mount the accessible UI / register <pallattu-export>
export function mountExportPanel(hostEl: HTMLElement) {
  registerPallattuExportElement();
  return new PallattuExport(hostEl, {
    document: doc,
    defaultFormat: 'pptx',
  });
}
```

---

## 8. Zero-Dependency Node.js Server-Side PPTX & PDF Generation (`@pallattu/export`)

Run `@pallattu/export/pptx` and `@pallattu/export/pdf` directly inside Express, Fastify, Hono, or Node.js (>= 18) workers with zero third-party dependencies or external browser binaries:

```ts
import { createExportDocument, renderExportTemplate } from '@pallattu/export';
import { exportPdfAsync } from '@pallattu/export/pdf';
import { exportPptx, fillPptxTemplate } from '@pallattu/export/pptx';

const doc = createExportDocument({
  title: 'Board Metrics Pack',
  sections: [
    {
      title: 'Revenue Summary',
      blocks: [
        { type: 'kpiRow', items: [{ label: 'ARR', value: '$14.8M', delta: '+18%', tone: 'positive' }] },
        { type: 'text', variant: 'paragraph', text: 'Generated in-process with zero external dependencies.' },
      ],
    },
  ],
});

const pdfArtifact = await exportPdfAsync(doc, {
  // Optional: embed & subset a TrueType (.ttf) font for Cyrillic, Greek, or CJK text in direct PDFs
  // fonts: { regular: notoSansTtfBytes, bold: notoSansBoldBytes, subset: true },
});
const pptxArtifact = exportPptx(doc); // Native <c:chart> blocks emit editable charts + embedded .xlsx
console.log(pdfArtifact.pageCount, pptxArtifact.pageCount);
```

---

## 9. Reusable Templates, Existing `.pptx` Filling & Scheduled Host Workers

Pair `renderExportTemplate()` (for structured `.pptx` and `.pdf` brand templates) or `fillPptxTemplate()` (for existing corporate `.pptx` decks) with your backend's own cron/queue scheduler:

```ts
import { renderExportTemplate } from '@pallattu/export';
import { exportPdfAsync } from '@pallattu/export/pdf';
import { fillPptxTemplate } from '@pallattu/export/pptx';

// A. Fill an existing corporate .pptx template, repeat slide 2, and append a branded summary slide
export async function buildCustomerDeckFromTemplate(templateBytes: Uint8Array, customer: { name: string; regions: Array<{ name: string; owner: string }> }) {
  return fillPptxTemplate(templateBytes, {
    title: `${customer.name} Quarterly Deck`,
    values: { customer },
    repeatSlides: [
      {
        slide: 2,
        items: customer.regions.map((r) => ({ values: { region: r } })),
      },
    ],
    appendSlides: [
      {
        title: 'Action Plan',
        blocks: [{ type: 'text', variant: 'bullets', items: ['Review renewal milestones', 'Confirm Q1 rollout targets'] }],
      },
    ],
  });
}

// B. Invoked by your backend cron / BullMQ / EventBridge worker with fresh tenant data
export async function runScheduledReportJob(tenantId: string, recipientEmail: string) {
  const freshData = await loadAuthorizedMetrics(tenantId); // Host-owned database/auth query
  const doc = renderExportTemplate(WEEKLY_EXECUTIVE_TEMPLATE, freshData);
  const pdfArtifact = await exportPdfAsync(doc);
  await sendViaHostMailer({ to: recipientEmail, attachment: pdfArtifact.bytes, fileName: pdfArtifact.fileName });
}
```

For Spring Boot, Python, or Go backends running scheduled or batch exports (either in-process with `pallattu-export-java` or via a lightweight Node.js sidecar using `@pallattu/export/schema.json`), see [export-worker-guide.md](./export-worker-guide.md).

---

## 10. Filter Popovers, Header Menus & Rich Cell Editors with Value Parsers

Configure `@pallattu/table` with Set Filter popovers, per-column header menus, pointer drag column reordering, spreadsheet keyboard entry (`singleClickEdit`, `typeToEdit`, `enterNavigatesVertically`), and `autocomplete`/`multiselect`/`textarea` editors paired with `valueParser`/`valueSetter`:

```ts
import { PallattuTable } from '@pallattu/table';

const table = new PallattuTable(document.getElementById('filters-editors-grid')!, {
  rows,
  rowKey: 'id',
  columnFilters: true,
  filterPopovers: true,
  headerMenus: true,
  columnDragReorder: true,
  editable: true,
  singleClickEdit: true,
  typeToEdit: true,
  enterNavigatesVertically: true,
  columns: [
    { key: 'account', label: 'Account', width: 170, filterType: 'text', headerTooltip: 'Primary contracting entity' },
    { key: 'region', label: 'Region', width: 120, filterType: 'set', editor: 'autocomplete', editorOptions: ['North', 'South', 'East', 'West'] },
    { key: 'tags', label: 'Tags', width: 170, editor: 'multiselect', editorOptions: ['SaaS', 'Renewal', 'EMEA', 'VIP'] },
    {
      key: 'arr',
      label: 'ARR',
      width: 120,
      align: 'right',
      filterType: 'number',
      valueFormat: 'currency',
      valueParser: (rawValue) => Number(String(rawValue).replace(/[^0-9.-]/g, '')),
      valueSetter: (row, nextValue) => ({ ...row, arr: Number(nextValue) }),
    },
    { key: 'notes', label: 'Notes', width: 180, editor: 'textarea', wrapHeaderText: true },
  ],
});

// Download filtered rows as an OpenXML workbook with frozen header and auto-filter
table.downloadXlsx('accounts-filtered.xlsx', { scope: 'filtered', freezeHeader: true, autoFilter: true });
```

---

## 11. Full-Row Edit, Inline CRUD, Workspace Panels, Sparklines & Streaming

Combine full-row editing (`editMode: 'row'`), inline Add Row / Delete Selected actions, row drag reordering, the drag-to-group bar (`groupPanel`, `groupDisplayType`, `groupIncludeFooter`), dockable `sideBar`, `statusBar`, inline SVG `sparkline` columns, and coalesced streaming updates via `applyTransactionAsync`:

```ts
import { PallattuTable } from '@pallattu/table';

const table = new PallattuTable(document.getElementById('workspace-crud-grid')!, {
  rows,
  rowKey: 'id',
  selectable: true,
  editable: true,
  editMode: 'row',
  allowRowAdd: true,
  allowRowDelete: true,
  rowDragReorder: true,
  createEmptyRow: () => ({ id: `W-${Date.now()}`, account: 'New Account', region: 'North', mrr: 4500, trend: [40, 44, 48] }),
  groupPanel: true,
  groupDisplayType: 'singleColumn',
  groupIncludeFooter: true,
  groupDefaultExpanded: 1,
  sideBar: { panels: ['columns', 'filters', 'pivot'], defaultPanel: 'columns' },
  statusBar: true,
  enableCellChangeFlash: true,
  conditionalFormats: [
    { id: 'mrr-scale', kind: 'colorScale', columnKey: 'mrr', colors: ['#eff6ff', '#1d4ed8'] },
    { id: 'mrr-icons', kind: 'iconSet', columnKey: 'mrr', iconSet: 'arrows' },
  ],
  onRowEditCommit: async (rowKey, _changes, nextRow) => {
    await saveWorkspaceRow(rowKey, nextRow);
  },
  columns: [
    { key: 'id', label: 'ID', width: 84, editable: false, pinned: 'left' },
    { key: 'account', label: 'Account', width: 160 },
    { key: 'region', label: 'Region', width: 110 },
    { key: 'mrr', label: 'MRR', width: 110, align: 'right', valueFormat: 'currency', editor: 'number', aggFunc: 'sum' },
    { key: 'trend', label: 'Trend', width: 110, sparkline: { type: 'area' }, editable: false },
  ],
});

// Coalesce high-frequency streaming ticks and flash changed cells
void table.applyTransactionAsync({ update: [{ id: 'W-101', mrr: 15250 }] });
```

---

## 12. US States / ISO-2 Maps, Native Vector PDF/PPTX, Server Pivot Transport & Live Multi-View Sync

Combine built-in US state (`us-states`) and country (`world-countries`) maps with pan/zoom, native vector SVG rendering inside `.pdf`/`.pptx` reports, HTTP server-side pivot & aggregation adapters, and multi-view state synchronization across split tables and dashboards:

```ts
import { createChart, scatterChartRenderers } from '@pallattu/charts/scatter';
import { canvasPlotInterceptor } from '@pallattu/charts/canvas';
import { createGeoMapChart } from '@pallattu/charts/geo';
import { createTableStateSync, createMemoryTableSyncHub } from '@pallattu/table';
import { createDeckStateSync, createMemoryDeckSyncHub } from '@pallattu/deck';
import { createHttpRemotePivotSource, createHttpAggregationAdapter, createTransport } from '@pallattu/transport';
import { createExportDocument } from '@pallattu/export';
import { exportPdf } from '@pallattu/export/pdf';
import { exportPptx } from '@pallattu/export/pptx';

// Headless generation or 100K-point high-density canvas scatter plot
const scatter = createChart(
  document.getElementById('dense-scatter')!,
  {
    type: 'scatter',
    renderer: 'auto', // switches to HiDPI <canvas> above 5,000 points while keeping SVG axes & tooltips
    canvasThreshold: 5000,
    xField: 'x',
    series: [{ key: 'y', label: 'Observation', color: '#2563eb' }],
    data: points,
  },
  { renderers: scatterChartRenderers, interceptors: [canvasPlotInterceptor] }
);
console.log(scatter.getRenderMeta().renderer);

// 1. Standalone US States map with pan/zoom and click-to-zoom
const map = createGeoMapChart(document.getElementById('us-map')!, {
  valueFormat: 'currency',
  geoMap: {
    map: 'us-states', // or 'world-countries'
    regionField: 'state',
    valueField: 'revenue',
    interactiveZoom: true,
    zoomOnSelect: true,
  },
  data: [{ state: 'CA', revenue: 940000 }, { state: 'TX', revenue: 760000 }, { state: 'NY', revenue: 820000 }],
});

// 2. Native vector chart export inside PDF and PPTX (no raster fallback required)
const reportDoc = createExportDocument({
  title: 'Regional Flow & State Pack',
  sections: [
    {
      title: 'US Revenue Map',
      blocks: [{ type: 'svg', markup: map.exportSvg() ?? '', alt: 'US Revenue Choropleth' }],
    },
  ],
});
const pdfArtifact = exportPdf(reportDoc);   // native PDF vector paths + /ExtGState opacity
const pptxArtifact = exportPptx(reportDoc); // native DrawingML <p:grpSp> + <a:custGeom>

// 3. Server-side pivot & aggregation HTTP adapters
const apiFetch = createTransport({ cache: { ttlMs: 30_000 }, dedupe: true });
const remotePivot = createHttpRemotePivotSource({
  url: '/api/table/pivot',
  fetch: apiFetch,
  defaultMeasures: [{ field: 'revenue', aggFunc: 'sum' }],
});
const aggAdapter = createHttpAggregationAdapter({ url: '/api/deck/aggregate', fetch: apiFetch });

// 4. Synchronize two views of a Table or Studio Dashboard without echo loops
const tableHub = createMemoryTableSyncHub();
createTableStateSync(primaryTable, { transport: tableHub, scopes: ['sorts', 'filters', 'search'] });
createTableStateSync(detailTable, { transport: tableHub, scopes: ['sorts', 'filters', 'search'] });

const deckHub = createMemoryDeckSyncHub();
createDeckStateSync(leftDeck, { transport: deckHub, scopes: ['filters', 'parameters', 'activePage'] });
createDeckStateSync(rightDeck, { transport: deckHub, scopes: ['filters', 'parameters', 'activePage'] });
```

---

## 13. Svelte 5 Actions with Table, Charts, Ingest, Export, and Studio (`@pallattu/svelte`)

Embed standalone products or the full Studio inside Svelte 4 or Svelte 5 apps with zero third-party adapter dependencies:

```svelte
<script lang="ts">
  import { createExportDocument, downloadPdf, downloadPptx } from '@pallattu/export';
  import { pallattuChart } from '@pallattu/svelte/charts';
  import { pallattuIngest } from '@pallattu/svelte/ingest';
  import { pallattuTable } from '@pallattu/svelte/table';
  import type { PallattuTable } from '@pallattu/table';

  let rows = $state([
    { id: 'ORD-101', region: 'North', revenue: 42000, orders: 120 },
    { id: 'ORD-102', region: 'South', revenue: 28500, orders: 85 },
  ]);
  let tableInstance = $state<PallattuTable | null>(null);
</script>

<div
  use:pallattuIngest={{
    schema: {
      fields: [
        { key: 'id', type: 'string', required: true },
        { key: 'region', type: 'string', required: true },
        { key: 'revenue', type: 'number', required: true },
        { key: 'orders', type: 'number', required: true },
      ],
    },
    onCommit: async ({ rows: batch }) => {
      rows = [...rows, ...(batch as typeof rows)];
      return { acceptedCount: batch.length };
    },
  }}
></div>

<div style="height: 260px" use:pallattuChart={{ type: 'bar', xField: 'region', yField: 'revenue', data: rows }}></div>

<div
  style="height: 260px"
  use:pallattuTable={{
    rows,
    rowKey: 'id',
    searchable: true,
    onInstance: (inst) => {
      tableInstance = inst;
    },
  }}
></div>

<button type="button" onclick={() => tableInstance?.downloadXlsx('orders.xlsx')}>XLSX</button>
<button
  type="button"
  onclick={() =>
    downloadPdf(
      createExportDocument({
        title: 'Orders Report',
        sections: [
          {
            title: 'Summary',
            blocks: [{ type: 'table', columns: [{ key: 'id', label: 'ID' }, { key: 'revenue', label: 'Revenue' }], rows }],
          },
        ],
      })
    )
  }
>
  PDF
</button>
```

---

## 14. Interactive Gantt & Resource Timeline (`@pallattu/schedule`)

Mount an interactive timeline with dependency cascading, critical-path highlighting, working-hours shading, and `<pallattu-schedule>` Web Component persistence:

```ts
import {
  PallattuSchedule,
  computeCriticalPath,
  registerPallattuScheduleElement,
  serializeScheduleConfig,
} from '@pallattu/schedule';

const resources = [
  { id: 'eng-1', label: 'Platform Team', group: 'Engineering' },
  { id: 'qa-1', label: 'QA Team', group: 'Quality' },
];
const tasks = [
  { id: 't1', resourceId: 'eng-1', title: 'API Schema', start: '2026-03-02T00:00:00Z', end: '2026-03-05T00:00:00Z', progress: 60 },
  { id: 't2', resourceId: 'qa-1', title: 'Integration Suite', start: '2026-03-05T00:00:00Z', end: '2026-03-07T00:00:00Z' },
];
const dependencies = [{ id: 'd1', fromTaskId: 't1', toTaskId: 't2', type: 'FS' as const }];

const schedule = new PallattuSchedule('#schedule-host', {
  resources,
  tasks,
  dependencies,
  zoom: 'day',
  showCriticalPath: true,
  workingHours: { workDays: [1, 2, 3, 4, 5], holidays: ['2026-03-09'] },
  onTaskChange: (ev) => {
    const json = serializeScheduleConfig({ schemaVersion: 1, resources, tasks: ev.tasks, dependencies });
    localStorage.setItem('ops-schedule', json);
  },
});

const cpm = computeCriticalPath(tasks, dependencies);
console.log('Critical path:', cpm.criticalTaskIds);

// Or use <pallattu-schedule> declaratively:
registerPallattuScheduleElement();
```

---

## 15. Visual Pipeline & Node Flow Canvas (`@pallattu/flow`)

Build interactive workflow editors with typed port validation, hierarchical auto-layout, alignment guides, undo/redo, standalone SVG export, and `<pallattu-flow>` state persistence across DOM moves:

```ts
import {
  FLOW_SCHEMA_VERSION,
  PallattuFlow,
  autoLayoutFlowGraph,
  registerPallattuFlowElement,
  serializeFlowConfig,
} from '@pallattu/flow';

const nodes = [
  { id: 'ingest', label: 'CSV Stream', type: 'source', x: 0, y: 0, ports: [{ id: 'out', direction: 'out' as const, dataType: 'table' }] },
  { id: 'agg', label: 'Aggregate', type: 'transform', x: 0, y: 0, ports: [{ id: 'in', direction: 'in' as const, dataType: 'table' }, { id: 'out', direction: 'out' as const, dataType: 'table' }] },
  { id: 'export', label: 'Dashboard Sink', type: 'destination', x: 0, y: 0, ports: [{ id: 'in', direction: 'in' as const, dataType: 'table' }] },
];
const edges = [
  { id: 'e1', sourceNodeId: 'ingest', sourcePortId: 'out', targetNodeId: 'agg', targetPortId: 'in' },
];

const laidOut = autoLayoutFlowGraph(nodes, edges, { direction: 'LR' });

const flow = new PallattuFlow('#flow-host', {
  direction: 'LR',
  snapToGrid: true,
  showMinimap: true,
  nodes: laidOut.nodes,
  edges,
  onChange: (ev) => {
    const json = serializeFlowConfig({
      schemaVersion: FLOW_SCHEMA_VERSION,
      direction: 'LR',
      nodes: ev.nodes,
      edges: ev.edges,
      groups: ev.groups,
    });
    localStorage.setItem('pipeline-flow', json);
  },
});

const svgMarkup = flow.exportSvg();

// Or use <pallattu-flow> declaratively:
registerPallattuFlowElement();
```

---

## 16. Visual Query Builder, Parameterized SQL & Table Sync (`@pallattu/query`)

Build nested filter trees, compile allowlisted parameterized SQL (`$1`/`?`), or sync rules directly to `@pallattu/table` and `@pallattu/data` with zero cross-package dependencies:

```ts
import {
  PallattuQuery,
  compileToSql,
  createRowFilterPredicate,
  registerPallattuQueryElement,
  toTableColumnFilters,
  type QueryFieldSchema,
} from '@pallattu/query';

const schema: QueryFieldSchema[] = [
  { name: 'status', label: 'Status', type: 'enum', column: 'orders.status', options: [{ value: 'open', label: 'Open' }] },
  { name: 'amount', label: 'Amount', type: 'number', column: 'orders.amount' },
];

const query = new PallattuQuery('#query-host', {
  schema,
  onChange: (ev) => {
    const { sql, params } = compileToSql(ev.ast, schema, { dialect: 'postgres' });
    const tableFilters = toTableColumnFilters(ev.ast, schema);
    if (!tableFilters.lossy) {
      // Pass tableFilters.columnFilters directly to PallattuTable.setColumnFilters(...)
      console.log('SQL:', sql, params, tableFilters.columnFilters);
    } else {
      const predicate = createRowFilterPredicate(ev.ast, schema);
      console.log('Fallback row predicate:', predicate);
    }
  },
});

registerPallattuQueryElement();
```

---

## 17. Import Change Review & Structured Approval Diffs (`@pallattu/diff`)

Compare incoming import rows or config revisions against existing records, review changes side by side, and selectively merge approved updates:

```ts
import {
  PallattuDiff,
  applyTableDiffDecisions,
  diffTable,
  registerPallattuDiffElement,
} from '@pallattu/diff';

const existingRows = [
  { id: 'SKU-101', name: 'Cloud Starter', price: 49 },
  { id: 'SKU-102', name: 'Legacy Add-on', price: 29 },
];
const importedRows = [
  { id: 'SKU-101', name: 'Cloud Starter', price: 59 },
  { id: 'SKU-103', name: 'Enterprise SLA', price: 499 },
];

const diff = diffTable(existingRows, importedRows, { keyField: 'id' });

const viewer = new PallattuDiff('#diff-host', {
  diff,
  layout: 'side-by-side',
  showApprovals: true,
  onDecisionChange: (ev) => {
    const mergedRows = applyTableDiffDecisions(existingRows, diff, ev.decisions);
    console.log('Merged rows after approvals:', mergedRows);
  },
});

registerPallattuDiffElement();
```

---

## 18. Multi-Step Onboarding Wizard & Draft Persistence (`@pallattu/forms`)

Render a multi-step enterprise onboarding wizard with conditional fields, repeatable member rows, localized currency formatting, async username checks, and local draft autosave:

```ts
import {
  FORMS_SCHEMA_VERSION,
  PallattuForm,
  parseFormDraft,
  registerPallattuFormElement,
  serializeFormDraft,
  type FormSchema,
} from '@pallattu/forms';

const schema: FormSchema = {
  schemaVersion: FORMS_SCHEMA_VERSION,
  title: 'Workspace Onboarding',
  steps: [
    {
      id: 'account',
      title: 'Account Details',
      fields: [
        {
          name: 'accountType',
          label: 'Account Type',
          type: 'select',
          required: true,
          defaultValue: 'personal',
          options: [
            { value: 'personal', label: 'Personal' },
            { value: 'business', label: 'Business' },
          ],
        },
        {
          name: 'companyName',
          label: 'Company Name',
          type: 'text',
          required: true,
          visibleWhen: { field: 'accountType', op: 'eq', value: 'business' },
        },
      ],
    },
    {
      id: 'team',
      title: 'Team & Budget',
      fields: [
        { name: 'budget', label: 'Monthly Budget', type: 'currency', currency: 'USD', min: 100 },
        {
          name: 'members',
          label: 'Team Members',
          type: 'array',
          minItems: 1,
          items: [{ name: 'email', label: 'Member Email', type: 'email', required: true }],
        },
      ],
    },
  ],
};

const savedJson = localStorage.getItem('onboarding-draft');
const restoredDraft = savedJson ? parseFormDraft(savedJson) : null;

const form = new PallattuForm(document.getElementById('form-host')!, {
  schema,
  initialValues: restoredDraft?.values,
  stepIndex: restoredDraft?.stepIndex ?? 0,
  onDraftSave: (draft) => localStorage.setItem('onboarding-draft', serializeFormDraft(draft)),
  onSubmit: ({ values }) => {
    localStorage.removeItem('onboarding-draft');
    console.log('Submitted onboarding:', values);
  },
});

registerPallattuFormElement();
```

---

## 19. Enterprise Grid Ergonomics, Collapsible Header Groups & Async Remote Set Filters (`@pallattu/table`)

Compose proportional `flex` columns, column locks (`lockPosition`, `lockPinned`, `lockVisible`), multi-tier collapsible header bands (`columnGroups`, `columnGroupShow`), conditional/cascading row selection (`isRowSelectable`, `groupSelectsChildren`), pointer drag cell ranges with smart series fill, imperative scroll/group controls, and async `remoteRowSource.getDistinctValues` Set Filter loading:

```ts
import { PallattuTable } from '@pallattu/table';

const localGrid = new PallattuTable(document.getElementById('ergonomics-grid')!, {
  rows: [
    { id: 'A-1', region: 'North', status: 'Active', q1: 100, q2: 120, h1Total: 220, notes: 'Renewal Q2' },
    { id: 'A-2', region: 'North', status: 'Locked', q1: 80, q2: 90, h1Total: 170, notes: 'Frozen contract' },
    { id: 'A-3', region: 'South', status: 'Active', q1: 140, q2: 160, h1Total: 300, notes: 'Expansion target' },
  ],
  rowKey: 'id',
  selectable: true,
  groupBy: 'region',
  groupSelectsChildren: true,
  isRowSelectable: (row) => row.status !== 'Locked',
  editable: true,
  columnGroups: [
    { id: 'Revenue/H1', label: 'H1 Breakdown', collapsible: true, defaultCollapsed: false },
  ],
  columns: [
    { key: 'id', label: 'ID', width: 90, lockPosition: 'left', lockPinned: true, lockVisible: true },
    { key: 'q1', label: 'Q1', group: ['Revenue', 'H1'], width: 100, columnGroupShow: 'open' },
    { key: 'q2', label: 'Q2', group: ['Revenue', 'H1'], width: 100, columnGroupShow: 'open' },
    { key: 'h1Total', label: 'H1 Total', group: ['Revenue', 'H1'], width: 110, columnGroupShow: 'closed' },
    { key: 'notes', label: 'Notes', flex: 1, minWidth: 140 },
  ],
});

// Imperative navigation and group controls
localGrid.collapseAllGroups();
localGrid.setGroupExpanded('North', true);
localGrid.toggleColumnGroup('Revenue/H1');
localGrid.scrollToRow('A-3', 'center');

// Remote Set Filter distinct value loading with AbortSignal
const remoteGrid = new PallattuTable(document.getElementById('remote-set-grid')!, {
  rows: [],
  rowKey: 'id',
  columnFilters: true,
  filterPopovers: true,
  columns: [
    { key: 'id', label: 'ID', width: 100 },
    { key: 'region', label: 'Region', width: 140, filterType: 'set' },
  ],
  remoteRowSource: {
    blockSize: 100,
    getRows: async ({ startRow, endRow, columnFilters, signal }) => {
      const res = await fetch('/api/orders/query', {
        method: 'POST',
        body: JSON.stringify({ startRow, endRow, columnFilters }),
        signal,
      });
      return res.json();
    },
    getDistinctValues: async ({ columnKey, searchQuery, columnFilters, filterSearch, signal }) => {
      const res = await fetch('/api/orders/distinct', {
        method: 'POST',
        body: JSON.stringify({ columnKey, searchQuery, columnFilters, filterSearch }),
        signal,
      });
      return res.json(); // e.g. [{ value: 'North', count: 420 }, { value: 'South', count: 310 }]
    },
  },
});
```

---

## 20. Single-Chart Subpath Bundle (`@pallattu/charts/pie` + `PallattuChartCore`)

Import only the chart family you need instead of pulling all 33 renderers into your app bundle (`@pallattu/charts/pie` measures `24.09 kB` ESM gzipped with shared core chunks vs `140.44 kB` ESM gzipped for the full root bundle):

```ts
import { createDonutChart } from '@pallattu/charts/pie';
import { PallattuChartCore } from '@pallattu/charts/core';
import { gaugeChartRenderers } from '@pallattu/charts/gauge';

// Option A: One-line family helper (bundles only core + pie/donut)
const donut = createDonutChart(document.getElementById('donut')!, {
  xField: 'segment',
  yField: 'revenue',
  valueFormat: 'currency',
  showLegend: true,
  data: [
    { segment: 'Enterprise', revenue: 420000 },
    { segment: 'Mid-Market', revenue: 260000 },
    { segment: 'Self-Serve', revenue: 145000 },
  ],
});

// Option B: Compose two specific families with PallattuChartCore
const gauge = new PallattuChartCore(
  document.getElementById('gauge')!,
  {
    type: 'gauge',
    gauge: { value: 84, max: 100, target: 80 },
    data: [],
  },
  { renderers: gaugeChartRenderers }
);
```

---

## 21. Declarative Flow DSL, Diagram Shapes & Class/ER Schemas (`@pallattu/flow/dsl`)

Parse declarative text diagrams (flowcharts, state machines, ER schemas, UML class diagrams, architectures, and mindmaps) into a validated, group-laid-out `FlowGraphConfig` and round-trip visual edits back into DSL text or JSON (`@pallattu/flow/dsl` is an optional subpath excluded from the root `@pallattu/flow` bundle):

```ts
import { PallattuFlow } from '@pallattu/flow';
import { parseFlowDsl, serializeFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  flow LR
  group intake "Intake Layer" {
    start([Receive Order])::trigger
    db[(Orders DB)]::storage
  }
  gate{Amount > $1,000?}
  done((Fulfill))

  start --> db -->|validated| gate
  gate -.->|review| done
`);

const flow = new PallattuFlow(document.getElementById('flow-dsl')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
  showMinimap: true,
});

// Round-trip canvas edits back into Flow DSL text
const updatedDsl = serializeFlowDsl({
  schemaVersion: 1,
  direction: parsed.config.direction,
  ...flow.getState(),
});
```

---

## 22. Sequence Diagrams, Swimlanes, Org Charts & Fullscreen Mode (`@pallattu/flow`)

Render sequence interaction diagrams (`sequenceDiagram` / `FlowSequenceDiagram`), swimlane process bands (`layoutMode: 'swimlane'`), and top-to-bottom org charts (`orgchart`) with a WCAG-accessible fullscreen toolbar toggle:

```ts
import { PallattuFlow, buildSequenceSvgMarkup } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const seq = parseFlowDsl(`
  sequenceDiagram
  actor user as "Browser User"
  service gateway "API Gateway"
  database db as "Orders DB"
  user ->>+ gateway: POST /checkout
  gateway ->>+ db: Insert order
  db -->>- gateway: orderId
  gateway -->>- user: 201 Created
`);

const flow = new PallattuFlow(document.getElementById('flow-seq')!, {
  nodes: [],
  edges: [],
  sequence: seq.config.sequence,
  showFullscreen: true,
  onFullscreenChange: (active) => console.log('Fullscreen active:', active),
});

// Standalone sequence SVG export
const svg = buildSequenceSvgMarkup(seq.config.sequence!, { theme: 'light' });
```

---

## 23. Git Branch & Release Commit Graphs (`@pallattu/flow`)

Render branch tracks, release tags, merges, cherry-picks, and highlighted/reverted commits from `gitgraph` DSL or JSON:

```ts
import { PallattuFlow, buildGitGraphSvgMarkup } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  gitgraph LR
  commit id: "c1" msg: "Init" tag: "v0.1"
  branch develop order: 1
  commit id: "c2" msg: "API core" type: HIGHLIGHT
  checkout main
  merge develop id: "c3" tag: "v1.0"
`);

const flow = new PallattuFlow(document.getElementById('flow-git')!, {
  nodes: [],
  edges: [],
  gitGraph: parsed.config.gitGraph,
});

const svg = buildGitGraphSvgMarkup(parsed.config.gitGraph!, { theme: 'light' });
```

---

## 24. Timeline & Milestone Roadmaps (`@pallattu/flow`)

Render chronological phase sections, period milestone pills, and stacked deliverable cards from `timeline` DSL or JSON:

```ts
import { PallattuFlow, buildTimelineSvgMarkup } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  timeline
  title Engineering Release Roadmap
  section Foundations
    Q1 : Schema Engine : Async Query
    Q2 : PDF/PPTX Export
  section Visual Studio
    Q3 : Sequence & Swimlane
    Q4 : Git & Timeline DSL
`);

const flow = new PallattuFlow(document.getElementById('flow-timeline')!, {
  nodes: [],
  edges: [],
  timeline: parsed.config.timeline,
});

const svg = buildTimelineSvgMarkup(parsed.config.timeline!, { theme: 'light' });
```

---

## 25. User Journey Maps (`@pallattu/flow`)

Render stage headers, task cards with `1-5` satisfaction ratings, actor badges, and sentiment curves from `journey` DSL or JSON:

```ts
import { PallattuFlow, buildJourneySvgMarkup } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  journey
  title Customer Onboarding Journey
  section Discovery
    Find API Docs: 5: Developer
    Compare Pricing: 3: Developer, Buyer
  section Activation
    Configure SAML: 2: Admin
    Deploy First Chart: 5: Developer, Admin
`);

const flow = new PallattuFlow(document.getElementById('flow-journey')!, {
  nodes: [],
  edges: [],
  journey: parsed.config.journey,
});

const svg = buildJourneySvgMarkup(parsed.config.journey!, { theme: 'light' });
```

---

## 26. C4 Context, Container & Component Architecture Diagrams (`@pallattu/flow`)

Compile `c4` / `c4context` / `c4container` / `c4component` DSL scripts with boundaries, actors, containers, databases, queues, and sync/async relationships into interactive `PallattuFlow` nodes and groups:

```ts
import { PallattuFlow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  c4 TB
  title Online Ordering Architecture
  person(customer, "Customer", "Places orders")
  system_boundary(orders, "Ordering Platform") {
    container(web, "Web App", "TypeScript UI", "Catalog & cart")
    container(api, "Order API", "Node.js HTTPS", "Checkout logic")
    container_db(db, "Orders DB", "PostgreSQL", "Order ledger")
    container_queue(events, "Event Bus", "Async Queue", "Fulfillment stream")
  }
  system_ext(payment, "Payment Gateway", "HTTPS API", "Card settlement")
  rel(customer, web, "Browses", "HTTPS")
  rel(web, api, "Places order", "JSON")
  rel(api, db, "Persists", "SQL/TLS")
  rel_async(api, events, "OrderPlaced", "Async")
  rel(api, payment, "Charges card", "REST")
`);

const flow = new PallattuFlow(document.getElementById('flow-c4')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});
```

---

## 27. Cloud & Kubernetes Deployment Topologies (`@pallattu/flow`)

Model VPCs, subnets, Kubernetes clusters, pods, firewalls, gateways, databases, caches, and object stores with built-in SVG icons via `deploy` DSL or JSON:

```ts
import { PallattuFlow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  deploy LR
  title Cloud & Kubernetes Production Topology
  user(users, "End Users", "HTTPS")
  cdn(edge, "Edge CDN", "Global Anycast")
  vpc(prod_vpc, "Production VPC", "10.0.0.0/16") {
    cluster(k8s, "K8s Compute Cluster") {
      pod(api_pod, "API Pods x6", "2 vCPU / 4 GB")
    }
    db(pg, "Primary RDS", "Multi-AZ Postgres")
  }
  link(users, edge, "HTTPS")
  link(edge, api_pod, "Route", "gRPC")
  api_pod --> pg : SQL/TLS
`);

const flow = new PallattuFlow(document.getElementById('flow-deploy')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});
```

---

## 28. Byte, Network Packet & Protocol Bit-Field Diagrams (`@pallattu/flow`)

Render RFC-style bit rulers, row byte/bit offsets, and word-wrapped header fields from `packet` DSL or JSON:

```ts
import { PallattuFlow, buildPacketSvgMarkup } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  packet
  title TCP Segment Header (RFC 9293)
  bits 32
  0-15: "Source Port"
  +16: "Destination Port"
  32-63: "Sequence Number"
  64-95: "Acknowledgment Number"
`);

const flow = new PallattuFlow(document.getElementById('flow-packet')!, {
  nodes: [],
  edges: [],
  packet: parsed.config.packet,
});

const svg = buildPacketSvgMarkup(parsed.config.packet!, { theme: 'light' });
```

---

## 29. BPMN 2.0 Process Diagrams (`@pallattu/flow`)

Model pools, swimlanes, start/intermediate/end event rings, XOR/AND/OR gateways, tasks, and dashed message flows from `bpmn` DSL or JSON:

```ts
import { PallattuFlow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  bpmn LR
  title Order Fulfillment Process (BPMN 2.0)
  lane(intake, "Order Intake") {
    start_event(start, "Order Placed")
    user_task(review, "Review Credit", "Manual queue")
    xor_gateway(gw1, "Approved?")
  }
  lane(fulfill, "Warehouse") {
    service_task(reserve, "Reserve Stock", "Inventory API")
    end_event(shipped, "Order Shipped")
  }
  flow(start, review)
  flow(review, gw1)
  flow(gw1, reserve, "Yes")
  message_flow(reserve, shipped, "Dispatch")
`);

const flow = new PallattuFlow(document.getElementById('flow-bpmn')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  layoutMode: parsed.config.layoutMode,
  direction: parsed.config.direction,
});
```

---

## 30. Block & Requirement Traceability Diagrams (`@pallattu/flow`)

Model system/security requirements, hardware design blocks, verification test cases, and `satisfies`/`verifies`/`derives`/`contains` traceability links from `req` DSL or JSON:

```ts
import { PallattuFlow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  req TB
  package(sys_pkg, "ECU Safety System") {
    functional_req r_heartbeat "Telemetry Heartbeat" {
      id: REQ-101
      risk: High
      verifymethod: Test
    }
    block ecu_fw "Telemetry MCU" {
      target: Cortex-M4
    }
    test_case tc_hil "HIL Timing Suite" {
      runner: Bench Rig
    }
  }
  ecu_fw - satisfies -> r_heartbeat
  tc_hil - verifies -> r_heartbeat
`);

const flow = new PallattuFlow(document.getElementById('flow-req')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});
```

---

## 31. Quadrant Priority Matrices (`@pallattu/flow`)

Plot 2x2 strategic prioritization items with labeled quadrant regions and axis endpoints from `quadrant` DSL or JSON:

```ts
import { PallattuFlow, buildQuadrantSvgMarkup } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  quadrant
  title Engineering Roadmap Prioritization
  x-axis Low Effort --> High Effort
  y-axis Low Impact --> High Impact
  quadrant-1 Strategic Bets
  quadrant-2 Quick Wins
  quadrant-3 Fill-Ins
  quadrant-4 Re-evaluate
  CSV Export Fix: [0.22, 0.86]
  SSO OIDC Support: [0.76, 0.84]
`);

const flow = new PallattuFlow(document.getElementById('flow-quadrant')!, {
  nodes: [],
  edges: [],
  quadrant: parsed.config.quadrant,
});

const svg = buildQuadrantSvgMarkup(parsed.config.quadrant!, { theme: 'light' });
```

---

## 32. UML Use-Case Diagrams (`@pallattu/flow`)

Model actors, system boundary frames, oval use-case nodes, and `uses`/`include`/`extend`/`generalizes` relationships from `usecase` DSL or JSON:

```ts
import { PallattuFlow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  usecase LR
  actor(shopper, "Shopper", "Web browser")
  system(storefront, "Ordering Platform") {
    usecase(uc_checkout, "Checkout Cart")
    usecase(uc_auth, "Sign In (OAuth2)")
    usecase(uc_promo, "Apply Coupon")
  }
  uses(shopper, uc_checkout)
  include(uc_checkout, uc_auth)
  extend(uc_promo, uc_checkout)
`);

const flow = new PallattuFlow(document.getElementById('flow-usecase')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});
```

---

## 33. Embedding Diagrams in Markdown (`@pallattu/flow/markdown`)

Render fenced `pallattu-flow`, `pflow`, or `pallattu-flow-json` code blocks directly into standalone SVG markup, `<pallattu-flow>` elements, or interactive `PallattuFlow` canvases with zero runtime dependencies:

```ts
import {
  markdownItPallattuFlow,
  remarkPallattuFlow,
  renderFlowBlockToHtml,
  renderFlowBlockToSvg,
  renderFlowBlocks,
} from '@pallattu/flow/markdown';

// Headless SVG rendering in Node or Edge runtimes (supports all 19 DSL types and JSON)
const svg = renderFlowBlockToSvg(
  `sequence
actor shopper "Shopper"
service api "Order API"
shopper ->> api: Submit Order`,
  { theme: 'light' }
);

// HTML wrapper (static <figure> SVG or <pallattu-flow> Web Component)
const wcHtml = renderFlowBlockToHtml('flow LR\na([Start]) --> b[Finish]', {
  mode: 'web-component',
  theme: 'dark',
  height: 360,
});

// Client-side DOM hydration of rendered Markdown HTML
const hydrated = renderFlowBlocks(document.querySelector('#docs-body'), {
  mode: 'interactive',
  theme: 'auto',
  height: 360,
});

// Unified / remark and markdown-it adapters (no external package imports required)
const remarkTransform = remarkPallattuFlow({ theme: 'light' });
void [svg, wcHtml, hydrated, remarkTransform, markdownItPallattuFlow];
```

---

## 34. UML Activity Diagrams with Control Nodes & Partitions (`@pallattu/flow/dsl`)

Author UML 2.5 Activity workflows with initial/activity-final/flow-final circles, `fork`/`join` sync bars, `send_signal`/`accept_event` nodes, object flows, and swimlane `partition` blocks:

```ts
import { PallattuFlow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  activity TB
  partition(intake, "Intake") {
    initial(start, "Start")
    action(validate, "Validate Request")
    fork(fk, "Split")
  }
  partition(workers, "Workers") {
    send_signal(emit, "Send Webhook")
    accept_event(ack, "Await Callback")
    join(jn, "Sync")
    final(done, "Done")
  }
  start --> validate
  validate --> fk
  fk --> emit
  fk --> ack
  emit --> jn
  ack --> jn
  jn --> done
`);

const flow = new PallattuFlow(document.getElementById('activity-host')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  layoutMode: parsed.config.layoutMode,
  direction: parsed.config.direction,
});
void flow;
```

---

## 35. UML Component Diagrams with Border Ports & Interface Connectors (`@pallattu/flow/dsl`)

Author UML 2.5 Component architectures with `component(...) { port(...) }`, `interface`, `artifact`, `database`, `provides` (lollipop), `requires` (socket), `assembly`, `delegates`, and `depends`:

```ts
import { PallattuFlow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  component LR
  subsystem(checkout, "Checkout") {
    component(gw, "API Gateway", "Edge") {
      port(p_pay, "Payments", out, right)
    }
    component(pay, "Billing Engine") {
      port(p_in, "Charge", in, left)
    }
  }
  interface(auth_if, "ITokenVerifier")
  provides(pay, auth_if)
  assembly(gw.p_pay, pay.p_in, "IPayment")
`);

const flow = new PallattuFlow(document.getElementById('component-host')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});
void flow;
```

---

## 36. UML Object Instance Snapshots (`@pallattu/flow/dsl`)

Author runtime instance snapshots with underlined `instance : Class` headers, `name = value` (or `name : Type = value`) slot compartments, and association/composition links:

```ts
import { PallattuFlow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  object LR
  snapshot(tx, "Order #104") {
    object order104 "order104 : Order" {
      orderId = "ORD-104"
      totalUsd : number = 249.50
    }
    object item1 "item1 : LineItem" {
      sku = "SKU-PRO-1"
      qty = 2
    }
  }
  order104 *-- item1 : items
`);

const flow = new PallattuFlow(document.getElementById('object-host')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});
void flow;
```

---

## 37. UML Package Hierarchies & Dependency Links (`@pallattu/flow/dsl`)

Author nested folder-tab package containers (`parentGroupId`, `variant: 'package'`), visibility indicators (`+`, `-`, `#`, `~`), and `<<import>>` / `<<access>>` / `<<merge>>` dependencies:

```ts
import { PallattuFlow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  package LR
  package(platform, "Platform", +) {
    package(core, "Core Domain", +) {
      package(orders_pkg, "Orders Model", +, "Entities")
      package(pricing_pkg, "Pricing Rules", ~)
    }
  }
  package(checkout_pkg, "Checkout App", +)
  import(checkout_pkg, orders_pkg)
  access(checkout_pkg, pricing_pkg)
  merge(pricing_pkg, orders_pkg)
`);

const flow = new PallattuFlow(document.getElementById('package-host')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});
void flow;
```

---

## 38. UML Timing Diagrams (`@pallattu/flow`, `@pallattu/flow/dsl`)

Author stepped lifeline waveforms over time with duration constraints and cross-lifeline event arrows:

```ts
import { PallattuFlow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  timing
  title TCP Three-Way Handshake Timing
  unit ms
  range 0..60
  lifeline client "Client" states [Closed, SynSent, Established]
  lifeline server "Server" states [Listen, SynRcvd, Established]
  at 0 client is Closed
  at 10 client is SynSent : Send SYN
  at 25 client is Established : ACK
  at 0 server is Listen
  at 15 server is SynRcvd : Recv SYN
  at 35 server is Established : Ready
  constraint client 10..25 : RTT 15 ms
  client@10 -> server@15 : SYN
  server@15 -> client@25 : SYN-ACK
`);

const flow = new PallattuFlow(document.getElementById('timing-host')!, {
  nodes: [],
  edges: [],
  timing: parsed.config.timing,
});
void flow;
```

---

## 39. UML Communication Diagrams (`@pallattu/flow/dsl`)

Author object collaboration graphs with numbered synchronous call and return links (`1:`, `1.1:`):

```ts
import { PallattuFlow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  communication LR
  actor(cust, "customer : Actor")
  object(ctrl, "checkout : Controller")
  object(inv, "inventory : InventorySvc")
  cust -> ctrl : 1: submitOrder(cartId)
  ctrl -> inv : 1.1: reserveStock(items)
  inv -.-> ctrl : 1.2: reservationId
  ctrl -.-> cust : 2: confirmation
`);

const flow = new PallattuFlow(document.getElementById('comm-host')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  direction: parsed.config.direction,
});
void flow;
```

---

## 40. UML Interaction Overview Diagrams (`@pallattu/flow`, `@pallattu/flow/dsl`)

Combine Activity control nodes (`initial`, `decision`, `fork`/`join`, `final`) with inline `sd` and `ref` interaction frames (`shape: 'interactionFrame'`):

```ts
import { PallattuFlow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  interaction TB
  initial(start, "Start")
  sd pay_flow "Capture Payment" {
    Checkout -> PaymentSvc: charge(orderId)
    PaymentSvc --> Checkout: receiptId
  }
  ref(audit_ref, "Log Audit Trail", "AuditSvc -> Ledger: appendEvent")
  final(done, "Done")
  start -> pay_flow
  pay_flow -> audit_ref
  audit_ref -> done
`);

const flow = new PallattuFlow(document.getElementById('interaction-host')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  direction: parsed.config.direction,
});
void flow;
```

---

## 41. UML Composite Structure Diagrams (`@pallattu/flow`, `@pallattu/flow/dsl`)

Author structured classifiers (`variant: 'composite'`), internal part compartments with square boundary ports, and assembly/delegation connectors:

```ts
import { PallattuFlow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  composite LR
  classifier(proc, "OrderProcessor") {
    port(http_in, "api : HttpPort")
    part(val, "validator : OrderValidator") {
      port(p_in, "ValidateIn", in, left)
      port(p_out, "ValidOrder", out, right)
    }
    part(pricer, "pricing : PricingEngine") {
      port(p_req, "QuoteReq", in, left)
    }
  }
  delegate(http_in, val.p_in, "POST /orders")
  assembly(val.p_out, pricer.p_req, "IPricing")
`);

const flow = new PallattuFlow(document.getElementById('composite-host')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});
void flow;
```

---

## 42. UML Profile Diagrams (`@pallattu/flow`, `@pallattu/flow/dsl`)

Define `<<metaclass>>` and `<<stereotype>>` tagged-value extensions joined by solid `filledTriangle` (`--|>`) extension arrows:

```ts
import { PallattuFlow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  profile TB
  profile(orm_prof, "persistenceProfile") {
    metaclass(mc_class, "Class")
    stereotype(st_entity, "Entity") {
      + tableName: String
      + audited: Boolean
    }
  }
  st_entity --|> mc_class : <<extend>>
`);

const flow = new PallattuFlow(document.getElementById('profile-host')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});
void flow;
```











---

## 38. Modular `@pallattu/flow/core` and Single-Diagram Subpaths

Use `@pallattu/flow/core` (`42.95 kB` gzip ESM closure) for standard node/edge flowcharts, UML structural/behavioral cards, C4, Deploy, and BPMN, and optionally import only the specialized diagram subpath your page renders (`@pallattu/flow/sequence`, `gitgraph`, `timeline`, `journey`, `packet`, `quadrant`, or `timing`).

```ts
import { createFlow, registerFlowRenderers } from '@pallattu/flow/core';
import { createSequenceFlow, sequenceFlowRenderer } from '@pallattu/flow/sequence';

// Dedicated subpath factory (bundles only @pallattu/flow/core + sequence)
const sequenceCanvas = createSequenceFlow(document.getElementById('seq-host')!, {
  sequence: {
    participants: [
      { id: 'web', label: 'Browser' },
      { id: 'api', label: 'Gateway' },
    ],
    messages: [{ id: 'm1', from: 'web', to: 'api', label: 'POST /orders' }],
  },
});

// Or opt into selected special renderers globally when using createFlow() / PallattuFlowCore
registerFlowRenderers([sequenceFlowRenderer]);
const coreCanvas = createFlow(document.getElementById('flow-host')!, {
  direction: 'LR',
  nodes: [
    { id: 'a', label: 'Ingest', x: 40, y: 60 },
    { id: 'b', label: 'Store', type: 'cylinder', x: 260, y: 60 },
  ],
  edges: [{ id: 'e1', sourceNodeId: 'a', targetNodeId: 'b' }],
});
```

---

## 43. SSR-First App UI Kit, Theme Bridge & Progressive Navigation (`@pallattu/ui`)

Render WCAG 2.2 AA tokens, display primitives, tabs, native `<details>` accordions, and workflow steppers on the server with zero dependencies, then progressively enhance them in the browser:

```ts
import { createThemeCss, mapHostPaletteToTokens } from '@pallattu/ui/tokens';
import { renderCalloutHtml, renderCardGridHtml, renderStatStripHtml } from '@pallattu/ui/primitives';
import { enhanceTabs, renderTabsHtml } from '@pallattu/ui/tabs';
import { enhanceAccordion, renderAccordionHtml } from '@pallattu/ui/accordion';
import { enhanceStepper, renderStepperHtml } from '@pallattu/ui/stepper';

const themeCss = createThemeCss({
  light: mapHostPaletteToTokens({ accent: '#4338ca', radius: 12 }),
  includePrimitivesCss: true,
});

// Server-side HTML string (works in Node, Deno, Bun, or edge workers with zero DOM)
const html =
  `<style>${themeCss}</style>` +
  renderStatStripHtml({
    items: [{ label: 'Open Requests', value: '24', delta: '+4', deltaDirection: 'up', tone: 'success' }],
  }) +
  renderCalloutHtml({ title: 'Synced', body: 'All devices online.', tone: 'info' }) +
  renderStepperHtml({
    ariaLabel: 'Approval stages',
    interactive: true,
    activeId: 'review',
    steps: [
      { id: 'draft', label: 'Draft' },
      { id: 'review', label: 'Manager Review' },
      { id: 'done', label: 'Approved' },
    ],
  }) +
  renderTabsHtml({
    ariaLabel: 'Record sections',
    items: [
      { id: 'overview', label: 'Overview', content: 'Summary details' },
      { id: 'faq', label: 'FAQ', content: 'Operational guidelines' },
    ],
  }) +
  renderAccordionHtml({
    showToggleAll: true,
    items: [{ id: 'ship', summary: 'Shipping schedule', content: 'Tuesdays and Thursdays', open: true }],
  }) +
  renderCardGridHtml({
    columns: 2,
    cards: [{ title: 'Camera #104', href: '/assets/104', badge: { label: 'Ready', tone: 'success' } }],
  });

// Client-side progressive enhancement (or mount PallattuTabs / <pallattu-tabs> directly)
if (typeof document !== 'undefined') {
  const root = document.getElementById('app')!;
  root.innerHTML = html;
  enhanceTabs(root, { onChange: (ev) => console.log('Tab:', ev.id) });
  enhanceAccordion(root, { onChange: (ev) => console.log('Open:', ev.openIds) });
  enhanceStepper(root, { onStepSelect: (ev) => console.log('Step:', ev.id) });
}
```

---

## 44. Native Modal Dialogs, Slide-Over Drawers, Action Menus & Toasts (`@pallattu/ui`)

Compose top-layer native `<dialog>` confirmation modals and slide-over drawers (`@pallattu/ui/dialog`), popover action menus (`@pallattu/ui/menu`), and persistent-friendly toast regions (`@pallattu/ui/toast`) with zero third-party dependencies:

```ts
import { PallattuDialog } from '@pallattu/ui/dialog';
import { PallattuMenu } from '@pallattu/ui/menu';
import { PallattuToastRegion } from '@pallattu/ui/toast';

const toasts = new PallattuToastRegion(document.getElementById('toast-host')!, {
  position: 'bottom-end',
  onAction: (toast) => console.log('Undo triggered for', toast.id),
});

const drawer = new PallattuDialog(document.getElementById('drawer-host')!, {
  id: 'asset-drawer',
  title: 'Archive Equipment',
  body: 'Archiving removes this asset from dispatch while keeping audit logs.',
  variant: 'drawer-end',
  closedBy: 'any',
  triggerLabel: 'Open Drawer',
  secondaryAction: { label: 'Cancel', returnValue: 'cancel', autofocus: true },
  primaryAction: { label: 'Archive', returnValue: 'archive', variant: 'danger' },
  onClose: ({ returnValue }) => {
    if (returnValue === 'archive') {
      toasts.show({
        title: 'Archived',
        message: 'Record moved to archive.',
        tone: 'success',
        action: { label: 'Undo' },
      });
    }
  },
});

const menu = new PallattuMenu(document.getElementById('menu-host')!, {
  triggerLabel: 'Actions',
  items: [
    { id: 'duplicate', label: 'Duplicate', shortcut: 'D' },
    { id: 'pin', kind: 'checkbox', label: 'Pinned', checked: true },
    { id: 'sep', kind: 'separator' },
    { id: 'archive', label: 'Archive...', danger: true },
  ],
  onSelect: ({ id }) => {
    if (id === 'archive') drawer.open();
  },
});
```

### 45. Accessible Kanban & Workflow Status Board (`@pallattu/ui/kanban`)

Render a WIP-limited kanban board cleanly on the server, then hydrate it with pointer drag-and-drop, single-pointer Previous/Next Move buttons, keyboard Grab-Move-Drop (`Space`/`Enter` + `ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown`), and `Ctrl/Cmd+Z` / `Ctrl/Cmd+Y` undo/redo:

```ts
import { createThemeCss } from '@pallattu/ui/tokens';
import {
  PallattuKanban,
  renderKanbanHtml,
  type UiKanbanSpec,
} from '@pallattu/ui/kanban';

const spec: UiKanbanSpec = {
  id: 'ops-board',
  ariaLabel: 'Release readiness board',
  enforceWipLimit: true,
  columns: [
    { id: 'backlog', title: 'Backlog', allowedTransitions: ['doing'] },
    { id: 'doing', title: 'In Progress', wipLimit: 2, allowedTransitions: ['backlog', 'done'] },
    { id: 'done', title: 'Done', allowedTransitions: ['doing'] },
  ],
  cards: [
    { id: 'kb-1', columnId: 'backlog', title: 'Verify dark theme contrast', subtitle: 'WCAG AA', tone: 'warning' },
    { id: 'kb-2', columnId: 'doing', title: 'Run packed consumer checks', badge: 'CI', tone: 'info' },
    { id: 'kb-3', columnId: 'done', title: 'Ship tokens subpath', badge: 'Done', tone: 'success' },
  ],
};

// Server render:
const styleTag = `<style>${createThemeCss({ includePrimitivesCss: true })}</style>`;
const html = styleTag + renderKanbanHtml(spec);

// Client hydration:
const board = new PallattuKanban('#kanban-mount', {
  ...spec,
  onCardMove: ({ cardId, toColumnId, toIndex }) => {
    console.log(`Moved ${cardId} -> ${toColumnId} (#${toIndex + 1})`);
  },
  onMoveRejected: ({ reason, targetColumnId }) => {
    console.warn(`Blocked move to ${targetColumnId}: ${reason}`);
  },
});
```

### 46. SSR-First Calendar & Reschedulable Agenda (`@pallattu/ui/calendar`)

Render a UTC-safe monthly calendar or agenda cleanly on the server without client timezone drift, then hydrate with roving keyboard grid navigation (`Arrow*`, `Home`/`End`, `PageUp`/`PageDown`), view switching (`month`, `week`, `day`, `agenda`), and immutable event rescheduling that preserves multi-day spans:

```ts
import { createThemeCss } from '@pallattu/ui/tokens';
import {
  PallattuCalendar,
  renderCalendarHtml,
  type UiCalendarSpec,
} from '@pallattu/ui/calendar';

const spec: UiCalendarSpec = {
  id: 'release-cal',
  view: 'month',
  focusDate: '2026-05-06',
  today: '2026-05-06',
  allowReschedule: true,
  events: [
    { id: 'ev-1', title: 'Maintenance Window', start: '2026-05-05', end: '2026-05-07', allDay: true, tone: 'accent' },
    { id: 'ev-2', title: 'Dispatch Sync', start: '2026-05-06', startTime: '09:30', endTime: '10:30', tone: 'info' },
  ],
};

// Server render:
const styleTag = `<style>${createThemeCss({ includePrimitivesCss: true })}</style>`;
const html = styleTag + renderCalendarHtml(spec);

// Client hydration:
const calendar = new PallattuCalendar('#calendar-mount', {
  ...spec,
  onEventReschedule: ({ event, previousStart, newStart }) => {
    console.log(`Moved ${event.title}: ${previousStart} -> ${newStart}`);
  },
});
```

### 47. Activity Timeline, Command Palette & Resizable Split-Pane Workbench (`@pallattu/ui`)

Compose an audit-ready timeline feed, fuzzy command palette dialog, and keyboard/pointer-resizable split-pane workbench with zero runtime dependencies:

```ts
import { createThemeCss } from '@pallattu/ui/tokens';
import { PallattuTimeline, renderTimelineHtml } from '@pallattu/ui/timeline';
import { PallattuCommand } from '@pallattu/ui/command';
import { PallattuSplitPane, renderSplitPaneHtml } from '@pallattu/ui/split-pane';

const timelineHtml = renderTimelineHtml({
  groupByDate: true,
  items: [
    { id: 't1', title: 'Deployed Release v1.6', timestamp: '2026-05-06 14:20', category: 'Deploy', tone: 'success' },
    { id: 't2', title: 'Rotated API Signing Keys', timestamp: '2026-05-06 10:05', category: 'Security', tone: 'info' },
  ],
});

const styleTag = `<style>${createThemeCss({ includePrimitivesCss: true })}</style>`;
const splitHtml =
  styleTag +
  renderSplitPaneHtml({
    initialRatio: 0.35,
    primaryTitle: 'Activity Feed',
    secondaryTitle: 'Inspector',
    primaryHtml: timelineHtml,
    secondaryText: 'Select an entry to view metadata.',
  });

const split = new PallattuSplitPane('#workbench-split', {
  initialRatio: 0.35,
  storageKey: 'ops-workbench-ratio',
  primaryTitle: 'Activity Feed',
  secondaryTitle: 'Inspector',
  primaryHtml: timelineHtml,
  secondaryText: 'Select an entry to view metadata.',
});

new PallattuTimeline('#workbench-split [data-pui-split-pane="primary"] .pui-split-pane-body', {
  groupByDate: true,
  items: [
    { id: 't1', title: 'Deployed Release v1.6', timestamp: '2026-05-06 14:20', category: 'Deploy', tone: 'success' },
  ],
});

new PallattuCommand('#workbench-cmd', {
  triggerLabel: 'Commands (Cmd+K)',
  globalShortcut: true,
  items: [{ id: 'reset-split', label: 'Reset Split Ratio', shortcut: 'R S' }],
  onSelect: ({ item }) => {
    if (item.id === 'reset-split') split.reset();
  },
});
```

### 48. Date Range Picker, Virtualized Async Combobox & Accessible Tree Explorer (`@pallattu/ui`)

Wire UTC date-range presets, an async-searchable virtualized multi-select combobox with `AbortController`, and a virtualized WAI-ARIA tree explorer cleanly with zero runtime dependencies:

```ts
import { PallattuDatePicker } from '@pallattu/ui/date-picker';
import { PallattuCombobox } from '@pallattu/ui/combobox';
import { PallattuTree } from '@pallattu/ui/tree';

new PallattuDatePicker('#dp-mount', {
  label: 'Reporting Window',
  mode: 'range',
  today: '2026-05-06',
  clearable: true,
  presets: [
    { id: 'last7', label: 'Last 7 days', relativeDays: 6, direction: 'past' },
    { id: 'last30', label: 'Last 30 days', relativeDays: 29, direction: 'past' },
  ],
  onChange: ({ range }) => console.log('Window:', range),
});

new PallattuCombobox('#cb-mount', {
  label: 'Stations',
  multiple: true,
  options: [],
  loadOptions: async (query, signal) => {
    const res = await fetch(`/api/stations?q=${encodeURIComponent(query)}`, { signal });
    return res.json();
  },
  onChange: ({ values }) => console.log('Selected:', values),
});

new PallattuTree('#tree-mount', {
  ariaLabel: 'Fleet hierarchy',
  nodes: [
    { id: 'north', label: 'North Grid', children: [{ id: 'n1', label: 'Station 01' }] },
  ],
  onSelect: ({ node }) => console.log('Active node:', node.id),
});
```

### 49. Using `@pallattu/ui` in React, Vue, Angular, and Svelte

Every interactive `@pallattu/ui` controller is wrapped under a dedicated optional `/ui` subpath in `@pallattu/react/ui`, `@pallattu/vue/ui`, `@pallattu/angular/ui`, and `@pallattu/svelte/ui`, leaving all sibling `@pallattu/*` packages optional and absent from your bundle:

```tsx
// React (@pallattu/react/ui)
import { PallattuKanbanView, PallattuDatePickerView } from '@pallattu/react/ui';

export function WorkflowPanel() {
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <PallattuDatePickerView mode="range" today="2026-05-06" />
      <PallattuKanbanView
        columns={[{ id: 'todo', title: 'To Do' }, { id: 'done', title: 'Done' }]}
        cards={[{ id: '1', columnId: 'todo', title: 'Verify tokens' }]}
      />
    </div>
  );
}
```

```vue
<!-- Vue 3 (@pallattu/vue/ui) -->
<script setup lang="ts">
import { PallattuTabsView, PallattuCalendarView } from '@pallattu/vue/ui';
</script>

<template>
  <PallattuTabsView
    :options="{
      items: [
        { id: 'overview', label: 'Overview', content: 'Ready' },
        { id: 'audit', label: 'Audit', content: 'Verified' },
      ],
    }"
  />
  <PallattuCalendarView :options="{ view: 'month', focusDate: '2026-05-06', events: [] }" />
</template>
```

```ts
// Angular standalone component (@pallattu/angular/ui)
import { Component } from '@angular/core';
import { PallattuCalendarComponent } from '@pallattu/angular/ui';

@Component({
  selector: 'app-schedule',
  standalone: true,
  imports: [PallattuCalendarComponent],
  template: '<pallattu-calendar-view [options]="{ view: \'month\', events: [] }" />',
})
export class ScheduleComponent {}
```

```svelte
<!-- Svelte 4 / 5 action (@pallattu/svelte/ui) -->
<script lang="ts">
  import { pallattuKanban } from '@pallattu/svelte/ui';
</script>

<div
  use:pallattuKanban={{
    columns: [{ id: 'todo', title: 'To Do' }, { id: 'done', title: 'Done' }],
    cards: [{ id: '1', columnId: 'todo', title: 'Verify tokens' }],
  }}
></div>
```

---

### 50. Standalone Visual Flow Editor with Palette, Inspector & Bidirectional DSL (`@pallattu/flow/editor`)

Embed the standalone visual diagram studio with zero Deck or Studio CSS, keyboard/drag/click palette insertion, live property editing, bidirectional DSL synchronization, undo/redo, and SVG export:

```ts
import { PallattuFlowEditor } from '@pallattu/flow/editor';

const editor = new PallattuFlowEditor(document.getElementById('flow-editor')!, {
  theme: 'light',
  direction: 'LR',
  initialDsl: `flow LR
gateway(API Gateway)::gateway --> auth(Auth Service)::service
auth --> db[(Users DB)]::db`,
  showPalette: true,
  showInspector: true,
  showDsl: true,
  onDslError: (err) => {
    if (err) {
      console.warn(`Line ${err.line}:${err.column}: ${err.message}`);
    }
  },
});

// Programmatic undo, redo, and SVG export:
editor.insertPaletteItem('icon-cache');
editor.undo();
editor.redo();
const svg = editor.exportSvg();
void svg;
```

---

### 51. Next.js App Router SSR, Client Hydration & Navigation Cleanup

In Next.js App Router, keep data fetching, theme token CSS, and pure HTML/SVG rendering in the Server Component (`app/reports/page.tsx`). Server rendering ends at the `'use client'` boundary (`ReportWorkspace.tsx`), which initializes browser interactions inside `useEffect` (or via `@pallattu/react/*` wrappers) and cleans up instances and in-flight requests when App Router navigates away.

```tsx
// app/reports/page.tsx (Server Component: Node / Edge SSR only)
import { createThemeCss } from '@pallattu/ui/tokens';
import { renderStatStripHtml } from '@pallattu/ui/primitives';
import { renderFlowBlockToSvg } from '@pallattu/flow/markdown';
import { ReportWorkspace } from './ReportWorkspace';

export default async function ReportsPage() {
  const rows = [
    { id: 'ORD-101', region: 'North', revenue: 42000 },
    { id: 'ORD-102', region: 'South', revenue: 28500 },
  ];

  // 1. Server rendering produces static theme CSS, UI HTML, and static SVG with zero client JS
  const themeCss = createThemeCss({ includePrimitivesCss: true });
  const summaryHtml = renderStatStripHtml({
    ariaLabel: 'Order metrics',
    items: [{ label: 'Orders', value: String(rows.length), tone: 'accent' }],
  });
  const pipelineSvg = renderFlowBlockToSvg('flow LR\ningest(Ingest) --> warehouse[(Warehouse)]', {
    theme: 'light',
  });

  // 2. Pass plain JSON-serializable props across the Server -> Client boundary
  return (
    <main>
      <style dangerouslySetInnerHTML={{ __html: themeCss }} />
      <div dangerouslySetInnerHTML={{ __html: summaryHtml }} />
      <div dangerouslySetInnerHTML={{ __html: pipelineSvg }} />
      <ReportWorkspace initialRows={rows} />
    </main>
  );
}
```

```tsx
// app/reports/ReportWorkspace.tsx ('use client' boundary: browser lifecycle & cleanup)
'use client';

import { useEffect, useRef } from 'react';
import { PallattuTableView } from '@pallattu/react/table';
import { PallattuFlowEditor } from '@pallattu/flow/editor';

export function ReportWorkspace({ initialRows }: { initialRows: Record<string, unknown>[] }) {
  const editorHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = editorHostRef.current;
    if (!host) return;
    const abortController = new AbortController();

    // 3. Initialize imperative browser controllers inside useEffect
    const editor = new PallattuFlowEditor(host, {
      initialDsl: 'flow LR\ningest(Ingest) --> warehouse[(Warehouse)]',
      showPalette: true,
      showInspector: true,
      showDsl: false,
    });

    // 4. Clean up observers, listeners, and pending async work on route navigation or Strict Mode unmount
    return () => {
      abortController.abort();
      editor.destroy();
    };
  }, []);

  return (
    <section style={{ display: 'grid', gap: 16 }}>
      {/* @pallattu/react/* wrappers render a host <div> on the server and destroy() on unmount */}
      <PallattuTableView rows={initialRows} rowKey="id" searchable style={{ height: 280 }} />
      <div ref={editorHostRef} style={{ minHeight: 540 }} />
    </section>
  );
}
```

---

### 52. Nuxt 3 SSR, Client Mounting & Route Teardown

In Nuxt 3, server rendering runs in `useAsyncData()` and pure HTML/token helpers (`createThemeCss`, `renderStatStripHtml`, `renderTabsHtml`) so the initial HTML response is styled and readable before JavaScript loads. Interactive browser controllers mount inside `onMounted()` (or `<ClientOnly>` with `@pallattu/vue/*`) and clean up in `onBeforeUnmount()` (plus `onDeactivated()` if `<KeepAlive>` is enabled) when Nuxt navigates between routes.

```vue
<!-- pages/operations.vue -->
<script setup lang="ts">
import { onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue';
import { createThemeCss } from '@pallattu/ui/tokens';
import { renderStatStripHtml } from '@pallattu/ui/primitives';
import { PallattuTableView } from '@pallattu/vue/table';
import type { PallattuFlowEditor } from '@pallattu/flow/editor';

// 1. Server rendering runs here: fetch rows + emit static theme CSS and SSR HTML
const { data: rows } = await useAsyncData('ops-rows', async () => [
  { id: 'ORD-101', region: 'North', revenue: 42000 },
  { id: 'ORD-102', region: 'South', revenue: 28500 },
]);

const themeCss = createThemeCss({ includePrimitivesCss: true });
const summaryHtml = renderStatStripHtml({
  ariaLabel: 'Operations summary',
  items: [{ label: 'Loaded rows', value: String(rows.value?.length ?? 0), tone: 'info' }],
});

useHead({ style: [{ innerHTML: themeCss }] });

// 2. Client-only boundary: mount imperative controllers after hydration
const editorHost = ref<HTMLElement | null>(null);
let editorInstance: PallattuFlowEditor | null = null;
let abortController: AbortController | null = null;

function teardownEditor() {
  abortController?.abort();
  abortController = null;
  editorInstance?.destroy();
  editorInstance = null;
}

onMounted(async () => {
  if (!import.meta.client || !editorHost.value) return;
  abortController = new AbortController();
  const { PallattuFlowEditor: EditorCtor } = await import('@pallattu/flow/editor');
  if (abortController.signal.aborted || !editorHost.value) return;
  editorInstance = new EditorCtor(editorHost.value, {
    initialDsl: 'flow LR\ningest(Ingest) --> warehouse[(Warehouse)]',
    showPalette: true,
    showInspector: true,
  });
});

// 3. Release ResizeObservers, DOM listeners, and pending requests on Nuxt route navigation
onBeforeUnmount(teardownEditor);
onDeactivated(teardownEditor);
</script>

<template>
  <main style="display: grid; gap: 16px; padding: 20px">
    <div v-html="summaryHtml" />
    <ClientOnly>
      <PallattuTableView
        :options="{ rows: rows ?? [], rowKey: 'id', searchable: true }"
        style="height: 280px"
      />
    </ClientOnly>
    <div ref="editorHost" style="min-height: 540px" />
  </main>
</template>
```

---

### 53. Astro SSR Islands & View Transitions Lifecycle

In Astro, frontmatter executes strictly on the server (or at build time), so pure SSR renderers (`createThemeCss`, `renderStatStripHtml`, `renderFlowBlockToSvg`) ship zero client JavaScript. Interactive controls mount inside a client `<script>` on `astro:page-load` and tear down cleanly on `astro:before-swap` and `pagehide` so Astro View Transitions never leak listeners or duplicate widgets.

```astro
---
// src/pages/architecture.astro (Server / Build-Time Frontmatter)
import { ClientRouter } from 'astro:transitions';
import { createThemeCss } from '@pallattu/ui/tokens';
import { renderCalloutHtml } from '@pallattu/ui/primitives';
import { renderFlowBlockToSvg } from '@pallattu/flow/markdown';

// 1. Server rendering ends after emitting static CSS, callout HTML, and fallback SVG
const themeCss = createThemeCss({ includePrimitivesCss: true });
const calloutHtml = renderCalloutHtml({
  title: 'Architecture Review',
  body: 'Server-rendered summary; interactive table and flow editor hydrate below.',
  tone: 'info',
});
const staticDiagramSvg = renderFlowBlockToSvg('flow LR\napi(API Gateway) --> db[(Orders DB)]', {
  theme: 'light',
});
---

<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Architecture Overview</title>
    <ClientRouter />
    <style set:html={themeCss}></style>
  </head>
  <body>
    <main style="display: grid; gap: 16px; padding: 24px">
      <div set:html={calloutHtml} />
      <div set:html={staticDiagramSvg} />
      <div id="astro-table-host" style="height: 260px"></div>
      <div id="astro-flow-host" style="min-height: 540px"></div>
    </main>

    <script>
      import { PallattuTable } from '@pallattu/table';
      import { PallattuFlowEditor } from '@pallattu/flow/editor';

      const activeCleanups: Array<() => void> = [];

      function teardownWidgets() {
        while (activeCleanups.length > 0) {
          const cleanup = activeCleanups.pop();
          cleanup?.();
        }
      }

      // 2. Initialize browser interactions on initial load and every Astro View Transition
      function initWidgets() {
        teardownWidgets();

        const tableHost = document.getElementById('astro-table-host');
        if (tableHost) {
          const table = new PallattuTable(tableHost, {
            rows: [
              { id: 'S-1', service: 'API Gateway', latencyMs: 14 },
              { id: 'S-2', service: 'Orders DB', latencyMs: 42 },
            ],
            rowKey: 'id',
            searchable: true,
          });
          activeCleanups.push(() => table.destroy());
        }

        const flowHost = document.getElementById('astro-flow-host');
        if (flowHost) {
          const editor = new PallattuFlowEditor(flowHost, {
            initialDsl: 'flow LR\napi(API Gateway)::gateway --> db[(Orders DB)]::db',
            showPalette: true,
            showInspector: true,
          });
          activeCleanups.push(() => editor.destroy());
        }
      }

      document.addEventListener('astro:page-load', initWidgets);
      // 3. Destroy mounted controllers before View Transitions swap the DOM or on page unload
      document.addEventListener('astro:before-swap', teardownWidgets);
      window.addEventListener('pagehide', teardownWidgets);
    </script>
  </body>
</html>
```

### 54. Remote Pivot & Nested Grouping (`@pallattu/table` + `@pallattu/transport`)

Wire an HTTP pivot source from `@pallattu/transport` into `PallattuTable` through host-owned fetch configuration using `createRemotePivotRowSource` and dynamic column generation:

```ts
import {
  PallattuTable,
  createRemotePivotColumnDefs,
  createRemotePivotRowSource,
} from '@pallattu/table';
import { createHttpRemotePivotSource } from '@pallattu/transport';

const transport = createHttpRemotePivotSource({
  url: '/api/analytics/remote-pivot',
  blockSize: 50,
  headers: { 'X-Workspace': 'finance' },
});

const baseColumns = [{ key: 'entity', label: 'Entity / Account', width: 220 }];
let table: PallattuTable;

const remoteRowSource = createRemotePivotRowSource({
  transport,
  defaultGroupKeys: ['region', 'country'],
  defaultMeasures: [{ field: 'revenue', aggFunc: 'sum' }],
  defaultPivot: { pivotMode: true, pivotCols: ['quarter'] },
  onPivotMetadataChange: (pivot) => {
    table.setColumns(
      createRemotePivotColumnDefs(baseColumns, pivot, [{ field: 'revenue', aggFunc: 'sum' }])
    );
  },
});

table = new PallattuTable(document.getElementById('table-host')!, {
  rows: [],
  rowKey: 'id',
  searchable: true,
  groupBy: ['region', 'country'],
  columns: baseColumns,
  remoteRowSource,
});
```

### 55. Synchronized Full Brush Range Highlighting Across Linked Charts (`@pallattu/charts`)

Link SVG and `<canvas>` charts with `createChartSync({ syncHover: true, syncBrush: true })` so brushing a range on one chart highlights the exact range band on sibling charts while keeping hover crosshairs independent:

```ts
import { PallattuChart, createChartSync } from '@pallattu/charts';

const chart1 = new PallattuChart(document.getElementById('chart-rev')!, {
  type: 'line',
  xField: 'month',
  series: [{ key: 'revenue', label: 'Revenue' }],
  crosshair: true,
  brushSelection: true,
  data: monthlyMetrics,
});

const chart2 = new PallattuChart(document.getElementById('chart-margin')!, {
  type: 'line',
  renderer: 'canvas',
  xField: 'month',
  series: [{ key: 'margin', label: 'Margin' }],
  crosshair: true,
  data: monthlyMetrics,
});

const sync = createChartSync({ syncHover: true, syncBrush: true });
sync.attach(chart1, 'revenue');
sync.attach(chart2, 'margin');

// Clearing selection removes the highlighted range across all linked charts:
document.getElementById('clear-btn')?.addEventListener('click', () => {
  chart1.clearSelection();
});
```

### 56. Optional Studio Dashboard Revision Comparison (`@pallattu/deck` + `@pallattu/diff`)

Compare two host-saved serialized `DeckConfig` revisions into structured widget, layout, and filter changes, and optionally render the interactive diff view with `@pallattu/diff`:

```ts
import {
  compareDeckRevisions,
  formatDeckRevisionSummary,
} from '@pallattu/deck';
import { PallattuDiff, diffJson } from '@pallattu/diff';

// Revision strings come from the host application's persistence layer
const comparison = compareDeckRevisions(savedRevision1Json, savedRevision2Json, {
  diffJson,
  ignoreKeys: ['revision'],
});

console.log('Summary:', comparison.summary);
console.log('Widget changes:', comparison.widgets);
console.log('Layout changes:', comparison.layout);
console.log('Filter changes:', comparison.filters);
console.log(formatDeckRevisionSummary(comparison));

if (comparison.hasChanges) {
  new PallattuDiff(document.getElementById('revision-diff-host')!, {
    diff: comparison.jsonDiff,
    layout: 'side-by-side',
  });
}
```

---

### 57. Switch, Popover, Segmented Chips, Pagination, Range Slider, File Upload & App Shell (`@pallattu/ui`)

Compose application navigation frames, interactive controls, and feedback primitives standalone with zero third-party runtime dependencies:

```ts
import { PallattuAppShell } from '@pallattu/ui/app-shell';
import { PallattuBreadcrumbs, PallattuPagination } from '@pallattu/ui/navigation';
import { PallattuPopover, PallattuTooltip } from '@pallattu/ui/popover';
import { PallattuSwitch, PallattuCodeSnippet, renderSkeletonHtml, renderProgressHtml } from '@pallattu/ui/primitives';
import { PallattuSegmented, PallattuChipGroup } from '@pallattu/ui/segmented';
import { PallattuSlider } from '@pallattu/ui/slider';
import { PallattuFileUpload } from '@pallattu/ui/file-upload';

const shell = new PallattuAppShell(document.getElementById('app-shell')!, {
  brandTitle: 'Fleet Ops',
  activeNavId: 'overview',
  navGroups: [
    {
      id: 'core',
      label: 'Operations',
      collapsible: true,
      items: [{ id: 'overview', label: 'Overview', icon: 'info' }],
    },
  ],
  onNavSelect: (item) => shell.update({ activeNavId: item.id }),
});

new PallattuBreadcrumbs('#breadcrumbs-host', {
  maxItems: 3,
  items: [
    { id: 'org', label: 'Fleet Ops', href: '/ops' },
    { id: 'region', label: 'North', href: '/ops/north' },
    { id: 'device', label: 'Sensor #104', current: true },
  ],
});

new PallattuSegmented('#segmented-host', {
  value: 'day',
  options: [
    { id: 'hour', label: 'Hourly' },
    { id: 'day', label: 'Daily' },
  ],
});

new PallattuChipGroup('#chips-host', {
  selectable: true,
  showClearAll: true,
  items: [{ id: 'online', label: 'Online', selected: true, removable: true, tone: 'success' }],
});

new PallattuSlider('#slider-host', {
  label: 'Target Latency',
  mode: 'range',
  min: 0,
  max: 500,
  range: [80, 260],
  unit: ' ms',
});

new PallattuPagination('#pagination-host', {
  page: 1,
  totalItems: 248,
  pageSize: 25,
  pageSizeOptions: [10, 25, 50],
});

new PallattuPopover('#popover-host', {
  triggerLabel: 'Threshold Policy',
  title: 'SLA Window',
  body: 'Alert when p95 latency stays above 260 ms for 3 intervals.',
});

new PallattuTooltip('#tooltip-host', {
  triggerLabel: 'Help',
  toggletip: true,
  content: 'Keyboard-accessible hint disclosure.',
});

new PallattuSwitch('#switch-host', { label: 'Enable webhook alerts', checked: true });
new PallattuCodeSnippet('#snippet-host', { code: 'npx vitest run packages/ui/tests/' });
new PallattuFileUpload('#upload-host', { accept: ['.csv', '.json'], maxFileSize: 5 * 1024 * 1024 });

const loadingHtml = renderSkeletonHtml({ variant: 'card' }) + renderProgressHtml({ value: 64, showValue: true });
void loadingHtml;
```

---

### 58. Banner, Carousel, Keyboard Toolbar, Context Menu, Rating, OTP, Color Picker & Transfer (`@pallattu/ui`)

Compose dismissible announcement banners, scroll-snap carousels, single-tab-stop toolbars, context menus, half-star ratings, SMS OTP forms, WCAG contrast color pickers, and searchable dual-list transfers standalone with zero dependencies:

```ts
import { PallattuCarousel } from '@pallattu/ui/carousel';
import { PallattuColorPicker } from '@pallattu/ui/color-picker';
import { PallattuContextMenu } from '@pallattu/ui/context-menu';
import { PallattuOtpInput } from '@pallattu/ui/otp';
import { PallattuBanner, renderDividerHtml, renderKbdHtml } from '@pallattu/ui/primitives';
import { PallattuRating } from '@pallattu/ui/rating';
import { PallattuToolbar } from '@pallattu/ui/toolbar';
import { PallattuTransfer } from '@pallattu/ui/transfer';

new PallattuBanner('#banner-host', {
  title: 'Firmware Update',
  message: 'Scheduled rollout starts Saturday at 02:00 UTC.',
  tone: 'info',
  dismissible: true,
});

const kbdAndDividerHtml = renderKbdHtml({ keys: ['Cmd', 'K'] }) + renderDividerHtml({ label: 'OR' });
void kbdAndDividerHtml;

new PallattuCarousel('#carousel-host', {
  ariaLabel: 'Featured devices',
  slides: [
    { id: 'cam', title: 'Thermal Camera #104', body: 'Calibrated for field deployment.' },
    { id: 'gw', title: 'Gateway Sensor #209', body: 'Battery check scheduled.' },
    { id: 'sw', title: 'Edge Switch #301', body: '10GbE uplink verified.' },
  ],
});

new PallattuToolbar('#toolbar-host', {
  ariaLabel: 'Editor formatting',
  groups: [
    { id: 'style', ariaLabel: 'Style', items: [{ id: 'pin', label: 'Pin', kind: 'toggle', pressed: true }] },
    { id: 'ops', ariaLabel: 'Actions', items: [{ id: 'save', label: 'Save', kind: 'action' }] },
  ],
});

new PallattuContextMenu('#context-host', {
  targetTitle: 'Q4 Telemetry Snapshot.csv',
  items: [
    { id: 'inspect', label: 'Inspect Schema' },
    { id: 'pin', label: 'Pin Widget', kind: 'checkbox', checked: true },
  ],
});

new PallattuRating('#rating-host', { label: 'Reliability', value: 4.5, max: 5, step: 0.5 });
new PallattuOtpInput('#otp-host', { label: 'SMS Code', length: 6, submitLabel: 'Verify' });
new PallattuColorPicker('#color-host', { label: 'Accent Color', value: '#1d4ed8', showContrast: true });
new PallattuTransfer('#transfer-host', {
  items: [
    { id: 'rev', label: 'Net Revenue' },
    { id: 'units', label: 'Units Sold' },
  ],
  selectedIds: ['rev'],
});
```





