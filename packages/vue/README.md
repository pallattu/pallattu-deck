# @pallattu/vue

Optional thin Vue 3 adapters for `@pallattu/table`, `@pallattu/charts`, `@pallattu/ingest`, `@pallattu/schedule`, `@pallattu/flow`, `@pallattu/query`, `@pallattu/diff`, `@pallattu/forms`, `@pallattu/ui`, and `@pallattu/deck`.

Install `@pallattu/vue` alongside whichever standalone Pallattu product you use. Subpath entry points ensure table-only, chart-only, or UI-only apps never pull Studio into their bundle.

## Subpath Entry Points

- `@pallattu/vue/table`: `Table`
- `@pallattu/vue/charts`: `Chart`
- `@pallattu/vue/ingest`: `Ingest`
- `@pallattu/vue/schedule`: `Schedule`
- `@pallattu/vue/flow`: `Flow`
- `@pallattu/vue/query`: `Query`
- `@pallattu/vue/diff`: `Diff`
- `@pallattu/vue/forms`: `Form`
- `@pallattu/vue/ui`: `Tabs`, `Accordion`, `Stepper`, `Dialog`, `Menu`, `Toast`, `Kanban`, `Calendar`, `Timeline`, `Command`, `SplitPane`, `DatePicker`, `Combobox`, `Tree`
- `@pallattu/vue/deck`: `Deck`

## Table Only

```bash
npm install @pallattu/table @pallattu/vue
```

```vue
<script setup lang="ts">
import { Table } from '@pallattu/vue/table';
</script>

<template>
  <Table
    :options="{
      rows: [{ id: '1', name: 'Widget A', price: 24 }],
      searchable: true,
      exportable: true,
    }"
  />
</template>
```

## Charts Only

```bash
npm install @pallattu/charts @pallattu/vue
```

```vue
<script setup lang="ts">
import { Chart } from '@pallattu/vue/charts';
</script>

<template>
  <Chart
    :options="{
      type: 'bar',
      xField: 'quarter',
      yField: 'revenue',
      data: [{ quarter: 'Q1', revenue: 42000 }],
    }"
  />
</template>
```

## Ingest Only

```bash
npm install @pallattu/ingest @pallattu/vue
```

```vue
<script setup lang="ts">
import { Ingest } from '@pallattu/vue/ingest';
</script>

<template>
  <Ingest
    :options="{
      schema: { fields: [{ key: 'orderId', type: 'string', required: true }] },
      batchSize: 200,
    }"
  />
</template>
```

## Studio (`@pallattu/deck`)

```bash
npm install @pallattu/deck @pallattu/vue
```

```vue
<script setup lang="ts">
import '@pallattu/deck/style.css';
import { Deck } from '@pallattu/vue/deck';
</script>

<template>
  <Deck mode="view" theme="light" />
</template>
```

Use a template `ref` and call `viewRef.value?.getInstance()` to invoke imperative methods on `Table`, `Chart`, `Ingest`, or `Deck`.

## UI Kit (`@pallattu/ui`)

```bash
npm install @pallattu/ui @pallattu/vue
```

```vue
<script setup lang="ts">
import { Tabs, Calendar } from '@pallattu/vue/ui';
</script>

<template>
  <Tabs :options="{ items: [{ id: 'a', label: 'Overview', content: 'Ready' }] }" />
  <Calendar :options="{ view: 'month', focusDate: '2026-05-06', events: [] }" />
</template>
```
