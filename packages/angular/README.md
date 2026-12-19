# @pallattu/angular

Optional thin standalone Angular adapters for `@pallattu/table`, `@pallattu/charts`, `@pallattu/ingest`, `@pallattu/schedule`, `@pallattu/flow`, `@pallattu/query`, `@pallattu/diff`, `@pallattu/forms`, `@pallattu/ui`, and `@pallattu/deck`.

Compiled with Angular Ivy partial compilation and exposed via independent subpath entry points so table-only, chart-only, or UI-only apps never pull Studio into their bundle.

## Subpath Entry Points

- `@pallattu/angular/table`: `TableComponent` (`<pallattu-table-view>`)
- `@pallattu/angular/charts`: `ChartComponent` (`<pallattu-chart-view>`)
- `@pallattu/angular/ingest`: `IngestComponent` (`<pallattu-ingest-view>`)
- `@pallattu/angular/schedule`: `ScheduleComponent` (`<pallattu-schedule-view>`)
- `@pallattu/angular/flow`: `FlowComponent` (`<pallattu-flow-view>`)
- `@pallattu/angular/query`: `QueryComponent` (`<pallattu-query-view>`)
- `@pallattu/angular/diff`: `DiffComponent` (`<pallattu-diff-view>`)
- `@pallattu/angular/forms`: `FormComponent` (`<pallattu-form-view>`)
- `@pallattu/angular/ui`: `TabsComponent`, `AccordionComponent`, `StepperComponent`, `DialogComponent`, `MenuComponent`, `ToastComponent`, `KanbanComponent`, `CalendarComponent`, `TimelineComponent`, `CommandComponent`, `SplitPaneComponent`, `DatePickerComponent`, `ComboboxComponent`, `TreeComponent`
- `@pallattu/angular/deck`: `DeckComponent` (`<pallattu-deck-view>`)

## Table Only

```bash
npm install @pallattu/table @pallattu/angular
```

```ts
import { Component } from '@angular/core';
import type { TableOptions } from '@pallattu/table';
import { TableComponent } from '@pallattu/angular/table';

@Component({
  selector: 'app-orders-table',
  standalone: true,
  imports: [TableComponent],
  template: '<pallattu-table-view [options]="tableOptions" />',
})
export class OrdersTableComponent {
  tableOptions: TableOptions = {
    rows: [{ id: '1', name: 'Widget A', price: 24 }],
    searchable: true,
    exportable: true,
  };
}
```

## Charts Only

```bash
npm install @pallattu/charts @pallattu/angular
```

```ts
import { ChartComponent } from '@pallattu/angular/charts';
```

## Ingest Only

```bash
npm install @pallattu/ingest @pallattu/angular
```

```ts
import { IngestComponent } from '@pallattu/angular/ingest';
```

## Studio (`@pallattu/deck`)

```bash
npm install @pallattu/deck @pallattu/angular
```

Import `@pallattu/deck/style.css` in your global stylesheet and use `<pallattu-deck-view>` from `@pallattu/angular/deck`. Access underlying `Table`, `Chart`, `Ingest`, or `Deck` instances via `@ViewChild` and `getInstance()`.

## UI Kit (`@pallattu/ui`)

```bash
npm install @pallattu/ui @pallattu/angular
```

```ts
import { Component } from '@angular/core';
import { TabsComponent, CalendarComponent } from '@pallattu/angular/ui';

@Component({
  selector: 'app-ops-ui',
  standalone: true,
  imports: [TabsComponent, CalendarComponent],
  template: `
    <pallattu-tabs-view [options]="{ items: [{ id: 'a', label: 'Overview', content: 'Ready' }] }" />
    <pallattu-calendar-view [options]="{ view: 'month', focusDate: '2026-05-06', events: [] }" />
  `,
})
export class OpsUiComponent {}
```
