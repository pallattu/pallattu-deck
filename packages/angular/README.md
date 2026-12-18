# @pallattu/angular

Optional thin standalone Angular adapters for `@pallattu/table`, `@pallattu/charts`, `@pallattu/ingest`, `@pallattu/schedule`, `@pallattu/flow`, `@pallattu/query`, `@pallattu/diff`, `@pallattu/forms`, `@pallattu/ui`, and `@pallattu/deck`.

Compiled with Angular Ivy partial compilation and exposed via independent subpath entry points so table-only, chart-only, or UI-only apps never pull Studio into their bundle.

## Subpath Entry Points

- `@pallattu/angular/table`: `PallattuTableComponent` (`<pallattu-table-view>`)
- `@pallattu/angular/charts`: `PallattuChartComponent` (`<pallattu-chart-view>`)
- `@pallattu/angular/ingest`: `PallattuIngestComponent` (`<pallattu-ingest-view>`)
- `@pallattu/angular/schedule`: `PallattuScheduleComponent` (`<pallattu-schedule-view>`)
- `@pallattu/angular/flow`: `PallattuFlowComponent` (`<pallattu-flow-view>`)
- `@pallattu/angular/query`: `PallattuQueryComponent` (`<pallattu-query-view>`)
- `@pallattu/angular/diff`: `PallattuDiffComponent` (`<pallattu-diff-view>`)
- `@pallattu/angular/forms`: `PallattuFormComponent` (`<pallattu-form-view>`)
- `@pallattu/angular/ui`: `PallattuTabsComponent`, `PallattuAccordionComponent`, `PallattuStepperComponent`, `PallattuDialogComponent`, `PallattuMenuComponent`, `PallattuToastComponent`, `PallattuKanbanComponent`, `PallattuCalendarComponent`, `PallattuTimelineComponent`, `PallattuCommandComponent`, `PallattuSplitPaneComponent`, `PallattuDatePickerComponent`, `PallattuComboboxComponent`, `PallattuTreeComponent`
- `@pallattu/angular/deck`: `PallattuDeckComponent` (`<pallattu-deck-view>`)

## Table Only

```bash
npm install @pallattu/table @pallattu/angular
```

```ts
import { Component } from '@angular/core';
import type { TableOptions } from '@pallattu/table';
import { PallattuTableComponent } from '@pallattu/angular/table';

@Component({
  selector: 'app-orders-table',
  standalone: true,
  imports: [PallattuTableComponent],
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
import { PallattuChartComponent } from '@pallattu/angular/charts';
```

## Ingest Only

```bash
npm install @pallattu/ingest @pallattu/angular
```

```ts
import { PallattuIngestComponent } from '@pallattu/angular/ingest';
```

## Studio (`@pallattu/deck`)

```bash
npm install @pallattu/deck @pallattu/angular
```

Import `@pallattu/deck/style.css` in your global stylesheet and use `<pallattu-deck-view>` from `@pallattu/angular/deck`. Access underlying `PallattuTable`, `PallattuChart`, `PallattuIngest`, or `PallattuDeck` instances via `@ViewChild` and `getInstance()`.

## UI Kit (`@pallattu/ui`)

```bash
npm install @pallattu/ui @pallattu/angular
```

```ts
import { Component } from '@angular/core';
import { PallattuTabsComponent, PallattuCalendarComponent } from '@pallattu/angular/ui';

@Component({
  selector: 'app-ops-ui',
  standalone: true,
  imports: [PallattuTabsComponent, PallattuCalendarComponent],
  template: `
    <pallattu-tabs-view [options]="{ items: [{ id: 'a', label: 'Overview', content: 'Ready' }] }" />
    <pallattu-calendar-view [options]="{ view: 'month', focusDate: '2026-05-06', events: [] }" />
  `,
})
export class OpsUiComponent {}
```
