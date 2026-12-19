# @pallattu/svelte

Optional zero-dependency Svelte action adapters (`use:action`) for standalone `@pallattu/table`, `@pallattu/charts`, `@pallattu/ingest`, `@pallattu/export`, `@pallattu/schedule`, `@pallattu/flow`, `@pallattu/query`, `@pallattu/diff`, `@pallattu/forms`, `@pallattu/ui`, and `@pallattu/deck` Studio.

Each subpath imports only the sibling `@pallattu/*` package you use, works identically in Svelte 4 and Svelte 5, and guards SSR execution when `document` is undefined.

## Installation

Install `@pallattu/svelte` alongside only the product package you want to embed:

```bash
# Standalone Table in Svelte
npm install @pallattu/table @pallattu/svelte

# Standalone Charts in Svelte
npm install @pallattu/charts @pallattu/svelte

# Standalone CSV/XLSX Ingest Wizard in Svelte
npm install @pallattu/ingest @pallattu/svelte

# Standalone PPTX/PDF/Print Export Panel in Svelte
npm install @pallattu/export @pallattu/svelte

# Full Dashboard Studio in Svelte
npm install @pallattu/deck @pallattu/svelte
```

## Subpath Entry Points

- `@pallattu/svelte/table`: `table` action (`TableActionParams`)
- `@pallattu/svelte/charts`: `chart` action (`ChartActionParams`)
- `@pallattu/svelte/ingest`: `ingest` action (`IngestActionParams`)
- `@pallattu/svelte/export`: `exportPanel` action (`ExportActionParams`)
- `@pallattu/svelte/ui`: `tabs`, `accordion`, `stepper`, `dialog`, `menu`, `toast`, `kanban`, `calendar`, `timeline`, `command`, `splitPane`, `datePicker`, `combobox`, `tree` (`Pallattu*ActionParams`)
- `@pallattu/svelte/deck`: `deck` action (`DeckActionParams`)
- `@pallattu/svelte`: barrel re-exporting all actions and types

## Quick Start (Svelte 5 Runes)

Give Table and Chart containers an explicit height so SVG viewports and virtualized rows measure cleanly.

```svelte
<script lang="ts">
  import { chart } from '@pallattu/svelte/charts';
  import { table } from '@pallattu/svelte/table';
  import type { Table } from '@pallattu/table';

  const orders = [
    { id: 'ORD-101', region: 'North', revenue: 42000, orders: 120 },
    { id: 'ORD-102', region: 'South', revenue: 28500, orders: 85 },
  ];

  let selectedRegion = $state<string | null>(null);
  let tableInstance = $state<Table | null>(null);

  let visibleRows = $derived(
    selectedRegion ? orders.filter((row) => row.region === selectedRegion) : orders
  );
</script>

<div
  style="height: 280px"
  use:chart={{
    type: 'bar',
    xField: 'region',
    yField: 'revenue',
    valueFormat: 'currency',
    data: orders,
    onSelect: (ev) => {
      const next = String(ev.value);
      selectedRegion = selectedRegion === next ? null : next;
    },
  }}
></div>

<div
  style="height: 280px"
  use:table={{
    rows: visibleRows,
    rowKey: 'id',
    searchable: true,
    pinnedTotals: true,
    columns: [
      { key: 'id', label: 'Order ID', width: 120 },
      { key: 'region', label: 'Region', width: 120 },
      { key: 'revenue', label: 'Revenue', align: 'right', valueFormat: 'currency', aggFunc: 'sum' },
    ],
    onInstance: (inst) => {
      tableInstance = inst;
    },
  }}
></div>
```

## UI Kit (`@pallattu/svelte/ui`)

```svelte
<script lang="ts">
  import { tabs, calendar } from '@pallattu/svelte/ui';
</script>

<div use:tabs={{ items: [{ id: 'a', label: 'Overview', content: 'Ready' }] }}></div>
<div use:calendar={{ view: 'month', focusDate: '2026-05-06', events: [] }}></div>
```

## Studio (`@pallattu/svelte/deck`)

Import `@pallattu/deck/style.css` once in your application root:

```svelte
<script lang="ts">
  import '@pallattu/deck/style.css';
  import { createDefaultConfig } from '@pallattu/deck';
  import { deck } from '@pallattu/svelte/deck';

  let mode = $state<'view' | 'edit'>('view');
  const config = createDefaultConfig({ id: 'sales', title: 'Sales Overview' });
</script>

<div
  use:deck={{
    config,
    datasets: [{ id: 'orders', rows: [{ region: 'North', revenue: 42000 }] }],
    mode,
    theme: 'light',
    onModeChange: (next) => {
      mode = next;
    },
  }}
></div>
```

## Host & Security Boundaries

All actions mount client-side inside browser `document` availability and return empty no-op hooks during SvelteKit SSR. The host application owns data fetching, authentication, authorization, and persistence callbacks (`onSave`, `onCommit`, `onServerExport`).
