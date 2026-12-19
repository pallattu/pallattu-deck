import {
  Chart,
  createChartTableSyncAdapter,
  type ChartType,
} from '@pallattu/charts';
import { Table, type TableColumn } from '@pallattu/table';
import { copyTextWithFeedback } from './docs-ui.js';

export interface StartHereOptions {
  onNavigateProduct: (product: string) => void;
  onOpenDoc: (docId: string) => void;
}

export interface StartHereController {
  refreshTheme: () => void;
}

type SandboxMode = 'table' | 'chart' | 'dashboard';
type DatasetId = 'clubs' | 'projects';
type QuickstartPkg = 'table' | 'charts' | 'deck' | 'flow' | 'ui';
type QuickstartFw = 'html' | 'react' | 'vue' | 'angular' | 'svelte';

interface ClubRow extends Record<string, unknown> {
  id: string;
  club: string;
  category: string;
  members: number;
  budget: number;
  spent: number;
}

interface ProjectRow extends Record<string, unknown> {
  id: string;
  project: string;
  team: string;
  tasks: number;
  budget: number;
  spent: number;
}

const CLUB_ROWS: ClubRow[] = [
  { id: 'c1', club: 'Robotics Club', category: 'Tech', members: 48, budget: 2400, spent: 1850 },
  { id: 'c2', club: 'Design Society', category: 'Arts', members: 34, budget: 1500, spent: 1120 },
  { id: 'c3', club: 'Coding Guild', category: 'Tech', members: 62, budget: 1900, spent: 1410 },
  { id: 'c4', club: 'Debate Union', category: 'Speech', members: 29, budget: 1200, spent: 840 },
  { id: 'c5', club: 'Music Lab', category: 'Arts', members: 41, budget: 2100, spent: 1690 },
];

const PROJECT_ROWS: ProjectRow[] = [
  { id: 'p1', project: 'Weather App', team: 'Frontend', tasks: 14, budget: 900, spent: 640 },
  { id: 'p2', project: 'Study Planner', team: 'Mobile', tasks: 22, budget: 1400, spent: 1180 },
  { id: 'p3', project: 'Quiz Bot', team: 'AI', tasks: 18, budget: 1200, spent: 920 },
  { id: 'p4', project: 'Budget Tracker', team: 'Data', tasks: 12, budget: 800, spent: 530 },
  { id: 'p5', project: 'Campus Map', team: 'Mobile', tasks: 25, budget: 1700, spent: 1390 },
];

const INSTALL_COMMANDS: Record<QuickstartPkg, Record<QuickstartFw, string>> = {
  table: {
    html: 'npm install @pallattu/table',
    react: 'npm install @pallattu/table @pallattu/react react react-dom',
    vue: 'npm install @pallattu/table @pallattu/vue vue',
    angular: 'npm install @pallattu/table @pallattu/angular @angular/core',
    svelte: 'npm install @pallattu/table @pallattu/svelte svelte',
  },
  charts: {
    html: 'npm install @pallattu/charts',
    react: 'npm install @pallattu/charts @pallattu/react react react-dom',
    vue: 'npm install @pallattu/charts @pallattu/vue vue',
    angular: 'npm install @pallattu/charts @pallattu/angular @angular/core',
    svelte: 'npm install @pallattu/charts @pallattu/svelte svelte',
  },
  deck: {
    html: 'npm install @pallattu/deck',
    react: 'npm install @pallattu/deck @pallattu/react react react-dom',
    vue: 'npm install @pallattu/deck @pallattu/vue vue',
    angular: 'npm install @pallattu/deck @pallattu/angular @angular/core',
    svelte: 'npm install @pallattu/deck @pallattu/svelte svelte',
  },
  flow: {
    html: 'npm install @pallattu/flow',
    react: 'npm install @pallattu/flow @pallattu/react react react-dom',
    vue: 'npm install @pallattu/flow @pallattu/vue vue',
    angular: 'npm install @pallattu/flow @pallattu/angular @angular/core',
    svelte: 'npm install @pallattu/flow @pallattu/svelte svelte',
  },
  ui: {
    html: 'npm install @pallattu/ui',
    react: 'npm install @pallattu/ui @pallattu/react react react-dom',
    vue: 'npm install @pallattu/ui @pallattu/vue vue',
    angular: 'npm install @pallattu/ui @pallattu/angular @angular/core',
    svelte: 'npm install @pallattu/ui @pallattu/svelte svelte',
  },
};

const QUICKSTART_SNIPPETS: Record<QuickstartPkg, Record<QuickstartFw, string>> = {
  table: {
    html: `import { Table } from '@pallattu/table';

new Table(document.getElementById('grid')!, {
  rows: [
    { club: 'Robotics Club', members: 48, budget: 2400 },
    { club: 'Design Society', members: 34, budget: 1500 },
  ],
  searchable: true,
  editable: true,
  pinnedTotals: true,
});`,
    react: `import { Table } from '@pallattu/react/table';

export function ClubsTable() {
  return (
    <Table
      rows={[
        { club: 'Robotics Club', members: 48, budget: 2400 },
        { club: 'Design Society', members: 34, budget: 1500 },
      ]}
      searchable
      editable
      pinnedTotals
    />
  );
}`,
    vue: `<script setup lang="ts">
import { Table } from '@pallattu/vue/table';
const rows = [
  { club: 'Robotics Club', members: 48, budget: 2400 },
  { club: 'Design Society', members: 34, budget: 1500 },
];
</script>

<template>
  <Table :rows="rows" searchable editable pinned-totals />
</template>`,
    angular: `import { Component } from '@angular/core';
import { TableComponent } from '@pallattu/angular/table';

@Component({
  selector: 'app-clubs-table',
  standalone: true,
  imports: [TableComponent],
  template: '<pallattu-table-view [rows]="rows" [searchable]="true" [editable]="true" />',
})
export class ClubsTableComponent {
  rows = [
    { club: 'Robotics Club', members: 48, budget: 2400 },
    { club: 'Design Society', members: 34, budget: 1500 },
  ];
}`,
    svelte: `<script lang="ts">
  import { table } from '@pallattu/svelte/table';
  const rows = [
    { club: 'Robotics Club', members: 48, budget: 2400 },
    { club: 'Design Society', members: 34, budget: 1500 },
  ];
</script>

<div use:table={{ rows, searchable: true, editable: true, pinnedTotals: true }}></div>`,
  },
  charts: {
    html: `import { createDonutChart } from '@pallattu/charts/pie';

createDonutChart(document.getElementById('chart')!, {
  xField: 'club',
  yField: 'budget',
  valueFormat: 'currency',
  data: [
    { club: 'Robotics Club', budget: 2400 },
    { club: 'Design Society', budget: 1500 },
    { club: 'Coding Guild', budget: 1900 },
  ],
});`,
    react: `import { Chart } from '@pallattu/react/charts';

export function ClubBudgetChart() {
  return (
    <Chart
      type="bar"
      xField="club"
      yField="budget"
      valueFormat="currency"
      data={[
        { club: 'Robotics Club', budget: 2400 },
        { club: 'Design Society', budget: 1500 },
      ]}
    />
  );
}`,
    vue: `<script setup lang="ts">
import { Chart } from '@pallattu/vue/charts';
const data = [
  { club: 'Robotics Club', budget: 2400 },
  { club: 'Design Society', budget: 1500 },
];
</script>

<template>
  <Chart type="bar" x-field="club" y-field="budget" value-format="currency" :data="data" />
</template>`,
    angular: `import { Component } from '@angular/core';
import { ChartComponent } from '@pallattu/angular/charts';

@Component({
  selector: 'app-budget-chart',
  standalone: true,
  imports: [ChartComponent],
  template: '<pallattu-chart-view type="bar" xField="club" yField="budget" [data]="data" />',
})
export class BudgetChartComponent {
  data = [
    { club: 'Robotics Club', budget: 2400 },
    { club: 'Design Society', budget: 1500 },
  ];
}`,
    svelte: `<script lang="ts">
  import { chart } from '@pallattu/svelte/charts';
  const data = [
    { club: 'Robotics Club', budget: 2400 },
    { club: 'Design Society', budget: 1500 },
  ];
</script>

<div use:chart={{ type: 'bar', xField: 'club', yField: 'budget', data }}></div>`,
  },
  deck: {
    html: `import '@pallattu/deck/style.css';
import { Deck, createDefaultConfig } from '@pallattu/deck';

new Deck(document.getElementById('studio')!, {
  config: createDefaultConfig({ id: 'campus', title: 'Campus Clubs' }),
  datasets: [{
    id: 'clubs',
    rows: [{ club: 'Robotics Club', members: 48, budget: 2400 }],
  }],
  mode: 'edit',
});`,
    react: `import '@pallattu/deck/style.css';
import { Deck } from '@pallattu/react/deck';
import { createDefaultConfig } from '@pallattu/deck';

const config = createDefaultConfig({ id: 'campus', title: 'Campus Clubs' });

export function CampusStudio() {
  return (
    <Deck
      config={config}
      datasets={[{ id: 'clubs', rows: [{ club: 'Robotics Club', members: 48, budget: 2400 }] }]}
      mode="edit"
    />
  );
}`,
    vue: `<script setup lang="ts">
import '@pallattu/deck/style.css';
import { Deck } from '@pallattu/vue/deck';
import { createDefaultConfig } from '@pallattu/deck';

const config = createDefaultConfig({ id: 'campus', title: 'Campus Clubs' });
const datasets = [{ id: 'clubs', rows: [{ club: 'Robotics Club', members: 48, budget: 2400 }] }];
</script>

<template>
  <Deck :config="config" :datasets="datasets" mode="edit" />
</template>`,
    angular: `import { Component } from '@angular/core';
import { DeckComponent } from '@pallattu/angular/deck';
import { createDefaultConfig } from '@pallattu/deck';

@Component({
  selector: 'app-campus-studio',
  standalone: true,
  imports: [DeckComponent],
  template: '<pallattu-deck-view [config]="config" [datasets]="datasets" mode="edit" />',
})
export class CampusStudioComponent {
  config = createDefaultConfig({ id: 'campus', title: 'Campus Clubs' });
  datasets = [{ id: 'clubs', rows: [{ club: 'Robotics Club', members: 48, budget: 2400 }] }];
}`,
    svelte: `<script lang="ts">
  import '@pallattu/deck/style.css';
  import { createDefaultConfig } from '@pallattu/deck';
  import { deck } from '@pallattu/svelte/deck';

  const config = createDefaultConfig({ id: 'campus', title: 'Campus Clubs' });
</script>

<div use:deck={{ config, datasets: [{ id: 'clubs', rows: [] }], mode: 'edit' }}></div>`,
  },
  flow: {
    html: `import { Flow } from '@pallattu/flow';

const flow = new Flow(document.getElementById('flow')!, {
  nodes: [
    { id: 'ingest', label: 'Ingest', x: 40, y: 80 },
    { id: 'store', label: 'Warehouse', x: 260, y: 80 },
  ],
  edges: [{ id: 'e1', sourceNodeId: 'ingest', targetNodeId: 'store' }],
});

// Clean up on teardown: flow.destroy();`,
    react: `import { Flow } from '@pallattu/react/flow';

export function PipelineDiagram() {
  return (
    <Flow
      nodes={[
        { id: 'ingest', label: 'Ingest', x: 40, y: 80 },
        { id: 'store', label: 'Warehouse', x: 260, y: 80 },
      ]}
      edges={[{ id: 'e1', sourceNodeId: 'ingest', targetNodeId: 'store' }]}
    />
  );
}`,
    vue: `<script setup lang="ts">
import { Flow } from '@pallattu/vue/flow';
const nodes = [
  { id: 'ingest', label: 'Ingest', x: 40, y: 80 },
  { id: 'store', label: 'Warehouse', x: 260, y: 80 },
];
const edges = [{ id: 'e1', sourceNodeId: 'ingest', targetNodeId: 'store' }];
</script>

<template>
  <Flow :nodes="nodes" :edges="edges" />
</template>`,
    angular: `import { Component } from '@angular/core';
import { FlowComponent } from '@pallattu/angular/flow';

@Component({
  selector: 'app-pipeline-diagram',
  standalone: true,
  imports: [FlowComponent],
  template: '<pallattu-flow-view [options]="options" />',
})
export class PipelineDiagramComponent {
  options = {
    nodes: [
      { id: 'ingest', label: 'Ingest', x: 40, y: 80 },
      { id: 'store', label: 'Warehouse', x: 260, y: 80 },
    ],
    edges: [{ id: 'e1', sourceNodeId: 'ingest', targetNodeId: 'store' }],
  };
}`,
    svelte: `<script lang="ts">
  import { flow } from '@pallattu/svelte/flow';
  const options = {
    nodes: [
      { id: 'ingest', label: 'Ingest', x: 40, y: 80 },
      { id: 'store', label: 'Warehouse', x: 260, y: 80 },
    ],
    edges: [{ id: 'e1', sourceNodeId: 'ingest', targetNodeId: 'store' }],
  };
</script>

<div use:flow={options}></div>`,
  },
  ui: {
    html: `import { Tabs } from '@pallattu/ui/tabs';

const tabs = new Tabs(document.getElementById('tabs')!, {
  items: [
    { id: 'overview', label: 'Overview', content: 'Project summary' },
    { id: 'activity', label: 'Activity', content: 'Recent updates' },
  ],
});

// Clean up on teardown: tabs.destroy();`,
    react: `import { Tabs } from '@pallattu/react/ui';

export function ProjectTabs() {
  return (
    <Tabs
      items={[
        { id: 'overview', label: 'Overview', content: 'Project summary' },
        { id: 'activity', label: 'Activity', content: 'Recent updates' },
      ]}
    />
  );
}`,
    vue: `<script setup lang="ts">
import { Tabs } from '@pallattu/vue/ui';
const options = {
  items: [
    { id: 'overview', label: 'Overview', content: 'Project summary' },
    { id: 'activity', label: 'Activity', content: 'Recent updates' },
  ],
};
</script>

<template>
  <Tabs :options="options" />
</template>`,
    angular: `import { Component } from '@angular/core';
import { TabsComponent } from '@pallattu/angular/ui';

@Component({
  selector: 'app-project-tabs',
  standalone: true,
  imports: [TabsComponent],
  template: '<pallattu-tabs-view [options]="options" />',
})
export class ProjectTabsComponent {
  options = {
    items: [
      { id: 'overview', label: 'Overview', content: 'Project summary' },
      { id: 'activity', label: 'Activity', content: 'Recent updates' },
    ],
  };
}`,
    svelte: `<script lang="ts">
  import { tabs } from '@pallattu/svelte/ui';
  const options = {
    items: [
      { id: 'overview', label: 'Overview', content: 'Project summary' },
      { id: 'activity', label: 'Activity', content: 'Recent updates' },
    ],
  };
</script>

<div use:tabs={options}></div>`,
  },
};

function wireTablistKeyboard(
  tablist: HTMLElement | null,
  onSelectButton: (btn: HTMLButtonElement) => void
): void {
  if (!tablist) return;
  const tabs = Array.from(tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => onSelectButton(tab));
    tab.addEventListener('keydown', (ev) => {
      const idx = tabs.indexOf(tab);
      if (idx < 0) return;
      let nextIdx = -1;
      if (ev.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
      else if (ev.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (ev.key === 'Home') nextIdx = 0;
      else if (ev.key === 'End') nextIdx = tabs.length - 1;
      if (nextIdx >= 0) {
        ev.preventDefault();
        const nextTab = tabs[nextIdx]!;
        nextTab.focus();
        onSelectButton(nextTab);
      }
    });
  });
}

async function copyWithFeedback(button: HTMLButtonElement | null, text: string, defaultLabel: string): Promise<void> {
  if (!button) return;
  await copyTextWithFeedback(button, text, { defaultLabel, durationMs: 1400 });
}

export function initStartHere(options: StartHereOptions): StartHereController {
  const controlsRoot = document.getElementById('sh-mini-controls');
  const previewRoot = document.getElementById('sh-mini-preview');
  const codeEl = document.getElementById('sh-mini-code');
  const copyMiniBtn = document.getElementById('sh-mini-copy-btn') as HTMLButtonElement | null;
  const sandboxTablist = document.getElementById('sh-sandbox-tablist');

  const installCmdEl = document.getElementById('sh-install-cmd');
  const copyInstallBtn = document.getElementById('sh-copy-install-btn') as HTMLButtonElement | null;
  const fwTablist = document.getElementById('sh-fw-tablist');
  const fwCodeEl = document.getElementById('sh-fw-code');
  const copyFwBtn = document.getElementById('sh-copy-fw-btn') as HTMLButtonElement | null;

  let sandboxMode: SandboxMode = 'table';
  let datasetId: DatasetId = 'clubs';
  let tableEditable = true;
  let tablePinnedTotals = true;
  let tableSearchable = true;
  let chartType: ChartType = 'bar';
  let chartCurrency = true;

  let quickstartPkg: QuickstartPkg = 'table';
  let quickstartFw: QuickstartFw = 'html';

  let activeTable: Table | null = null;
  let activeChart: Chart | null = null;
  let activeDashboardTable: Table | null = null;
  let activeDashboardChart: Chart | null = null;

  function teardownPreview(): void {
    activeTable?.destroy();
    activeTable = null;
    activeChart?.destroy();
    activeChart = null;
    activeDashboardTable?.destroy();
    activeDashboardTable = null;
    activeDashboardChart?.destroy();
    activeDashboardChart = null;
    if (previewRoot) previewRoot.innerHTML = '';
  }

  function getActiveRows(): Array<Record<string, unknown>> {
    return datasetId === 'clubs'
      ? CLUB_ROWS.map((row) => ({ ...row }))
      : PROJECT_ROWS.map((row) => ({ ...row }));
  }

  function getLabelField(): string {
    return datasetId === 'clubs' ? 'club' : 'project';
  }

  function getGroupField(): string {
    return datasetId === 'clubs' ? 'category' : 'team';
  }

  function buildTableColumns(): TableColumn[] {
    if (datasetId === 'clubs') {
      return [
        { key: 'club', label: 'Club', width: 140 },
        { key: 'category', label: 'Category', width: 95 },
        { key: 'members', label: 'Members', align: 'right', width: 90 },
        { key: 'budget', label: 'Budget', align: 'right', valueFormat: 'currency', width: 100 },
        { key: 'spent', label: 'Spent', align: 'right', valueFormat: 'currency', width: 100 },
      ];
    }
    return [
      { key: 'project', label: 'Project', width: 140 },
      { key: 'team', label: 'Team', width: 95 },
      { key: 'tasks', label: 'Tasks', align: 'right', width: 80 },
      { key: 'budget', label: 'Budget', align: 'right', valueFormat: 'currency', width: 100 },
      { key: 'spent', label: 'Spent', align: 'right', valueFormat: 'currency', width: 100 },
    ];
  }

  function buildTableSnippet(): string {
    const sampleName = datasetId === 'clubs' ? 'Robotics Club' : 'Weather App';
    const keyName = getLabelField();
    return `import { Table } from '@pallattu/table';

const table = new Table(document.getElementById('grid')!, {
  rows: [
    { ${keyName}: '${sampleName}', budget: ${datasetId === 'clubs' ? 2400 : 900}, spent: ${datasetId === 'clubs' ? 1850 : 640} },
    // ...more rows
  ],
  editable: ${tableEditable},
  pinnedTotals: ${tablePinnedTotals},
  searchable: ${tableSearchable},
});`;
  }

  function buildChartSnippet(): string {
    const xField = getLabelField();
    const formatLine = chartCurrency ? "\n  valueFormat: 'currency'," : '';
    if (chartType === 'donut') {
      return `import { createDonutChart } from '@pallattu/charts/pie';

const chart = createDonutChart(document.getElementById('chart')!, {
  xField: '${xField}',
  yField: 'budget',${formatLine}
  data: rows,
});`;
    }
    return `import { Chart } from '@pallattu/charts';

const chart = new Chart(document.getElementById('chart')!, {
  type: '${chartType}',
  xField: '${xField}',
  yField: 'budget',${formatLine}
  data: rows,
});`;
  }

  function buildDashboardSnippet(): string {
    const groupField = getGroupField();
    return `import { Chart, createChartTableSyncAdapter } from '@pallattu/charts';
import { Table } from '@pallattu/table';

const table = new Table(tableEl, { rows, rowKey: 'id' });
const sync = createChartTableSyncAdapter({
  applyTableFilter: (field, value) =>
    table.setColumnFilter(field, value ? { type: 'set', values: [String(value)] } : null),
  applyTableRange: () => {},
  applyChartSelection: (category) => chart.setSelectedCategory(category),
});

const chart = new Chart(chartEl, {
  type: 'bar',
  xField: '${groupField}',
  yField: 'budget',
  data: rows,
  onSelect: (ev) => sync.handleChartSelect(ev),
});`;
  }

  function renderControls(): void {
    if (!controlsRoot) return;
    controlsRoot.innerHTML = '';

    // Shared dataset switcher
    const dsGroup = document.createElement('div');
    dsGroup.className = 'sh-control-group';
    const dsLabel = document.createElement('span');
    dsLabel.className = 'sh-control-label';
    dsLabel.textContent = '1. Pick sample data:';
    const dsButtons = document.createElement('div');
    dsButtons.className = 'sh-btn-group';

    const clubsBtn = document.createElement('button');
    clubsBtn.type = 'button';
    clubsBtn.className = `sh-btn${datasetId === 'clubs' ? ' active' : ''}`;
    clubsBtn.textContent = 'Campus Clubs';
    clubsBtn.addEventListener('click', () => {
      datasetId = 'clubs';
      renderSandbox();
    });

    const projectsBtn = document.createElement('button');
    projectsBtn.type = 'button';
    projectsBtn.className = `sh-btn${datasetId === 'projects' ? ' active' : ''}`;
    projectsBtn.textContent = 'Course Projects';
    projectsBtn.addEventListener('click', () => {
      datasetId = 'projects';
      renderSandbox();
    });

    dsButtons.append(clubsBtn, projectsBtn);
    dsGroup.append(dsLabel, dsButtons);
    controlsRoot.appendChild(dsGroup);

    if (sandboxMode === 'table') {
      const optGroup = document.createElement('div');
      optGroup.className = 'sh-control-group';
      const optLabel = document.createElement('span');
      optLabel.className = 'sh-control-label';
      optLabel.textContent = '2. Toggle table features:';
      optGroup.appendChild(optLabel);

      const addToggle = (
        id: string,
        labelText: string,
        checked: boolean,
        onChange: (next: boolean) => void
      ): void => {
        const label = document.createElement('label');
        label.className = 'sh-checkbox-row';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.id = id;
        input.checked = checked;
        input.addEventListener('change', () => {
          onChange(input.checked);
          renderSandbox();
        });
        const span = document.createElement('span');
        span.textContent = labelText;
        label.append(input, span);
        optGroup.appendChild(label);
      };

      addToggle('sh-chk-editable', 'Allow cell editing (double-click any cell)', tableEditable, (v) => {
        tableEditable = v;
      });
      addToggle('sh-chk-totals', 'Show totals row at bottom', tablePinnedTotals, (v) => {
        tablePinnedTotals = v;
      });
      addToggle('sh-chk-search', 'Show search bar', tableSearchable, (v) => {
        tableSearchable = v;
      });

      controlsRoot.appendChild(optGroup);
    } else if (sandboxMode === 'chart') {
      const typeGroup = document.createElement('div');
      typeGroup.className = 'sh-control-group';
      const typeLabel = document.createElement('span');
      typeLabel.className = 'sh-control-label';
      typeLabel.textContent = '2. Pick chart style:';
      const btnRow = document.createElement('div');
      btnRow.className = 'sh-btn-group';

      const styles: Array<{ type: ChartType; label: string }> = [
        { type: 'bar', label: 'Bar' },
        { type: 'donut', label: 'Donut' },
        { type: 'line', label: 'Line' },
      ];
      for (const s of styles) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `sh-btn${chartType === s.type ? ' active' : ''}`;
        btn.dataset.shChartType = s.type;
        btn.textContent = s.label;
        btn.addEventListener('click', () => {
          chartType = s.type;
          renderSandbox();
        });
        btnRow.appendChild(btn);
      }

      const fmtLabel = document.createElement('label');
      fmtLabel.className = 'sh-checkbox-row';
      const fmtCheck = document.createElement('input');
      fmtCheck.type = 'checkbox';
      fmtCheck.id = 'sh-chk-currency';
      fmtCheck.checked = chartCurrency;
      fmtCheck.addEventListener('change', () => {
        chartCurrency = fmtCheck.checked;
        renderSandbox();
      });
      const fmtSpan = document.createElement('span');
      fmtSpan.textContent = 'Format numbers as currency ($)';
      fmtLabel.append(fmtCheck, fmtSpan);

      typeGroup.append(typeLabel, btnRow, fmtLabel);
      controlsRoot.appendChild(typeGroup);
    } else {
      const dashGroup = document.createElement('div');
      dashGroup.className = 'sh-control-group';
      const dashLabel = document.createElement('span');
      dashLabel.className = 'sh-control-label';
      dashLabel.textContent = '2. Try cross-filtering:';
      const hint = document.createElement('p');
      hint.className = 'sh-muted';
      hint.textContent = 'Click any bar on the chart to filter the table right next to it.';

      const status = document.createElement('div');
      status.id = 'sh-dash-status';
      status.className = 'sh-pill';
      status.textContent = 'Showing all rows';

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.id = 'sh-dash-clear-btn';
      clearBtn.className = 'sh-btn';
      clearBtn.textContent = 'Clear filter';

      const openFullBtn = document.createElement('button');
      openFullBtn.type = 'button';
      openFullBtn.className = 'sh-btn';
      openFullBtn.textContent = 'Open Full Drag-and-Drop Studio ↓';
      openFullBtn.addEventListener('click', () => {
        document.getElementById('studio-live-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });

      dashGroup.append(dashLabel, hint, status, clearBtn, openFullBtn);
      controlsRoot.appendChild(dashGroup);
    }
  }

  function renderPreviewAndCode(): void {
    teardownPreview();
    if (!previewRoot) return;

    const rows = getActiveRows();

    if (sandboxMode === 'table') {
      const host = document.createElement('div');
      host.style.height = '240px';
      previewRoot.appendChild(host);

      activeTable = new Table(host, {
        rows,
        rowKey: 'id',
        columns: buildTableColumns(),
        editable: tableEditable,
        pinnedTotals: tablePinnedTotals,
        searchable: tableSearchable,
        exportable: false,
        density: 'compact',
      });
      if (codeEl) codeEl.textContent = buildTableSnippet();
    } else if (sandboxMode === 'chart') {
      const host = document.createElement('div');
      host.style.height = '240px';
      previewRoot.appendChild(host);

      activeChart = new Chart(host, {
        type: chartType,
        xField: getLabelField(),
        yField: 'budget',
        valueFormat: chartCurrency ? 'currency' : 'number',
        data: rows,
      });
      if (codeEl) codeEl.textContent = buildChartSnippet();
    } else {
      const split = document.createElement('div');
      split.className = 'sh-preview-split';

      const chartHost = document.createElement('div');
      chartHost.style.height = '235px';
      const tableHost = document.createElement('div');
      tableHost.style.height = '235px';
      split.append(chartHost, tableHost);
      previewRoot.appendChild(split);

      const groupField = getGroupField();
      const groupedMap = new Map<string, number>();
      for (const row of rows) {
        const key = String(row[groupField] ?? '');
        const val = Number(row.budget ?? 0);
        groupedMap.set(key, (groupedMap.get(key) ?? 0) + val);
      }
      const chartData = Array.from(groupedMap.entries()).map(([group, budget]) => ({
        [groupField]: group,
        budget,
      }));

      activeDashboardTable = new Table(tableHost, {
        rows,
        rowKey: 'id',
        columns: buildTableColumns(),
        searchable: false,
        exportable: false,
        density: 'compact',
      });

      const statusEl = document.getElementById('sh-dash-status');
      const sync = createChartTableSyncAdapter({
        applyTableFilter(field, value) {
          if (!activeDashboardTable) return;
          if (value === undefined || value === null) {
            activeDashboardTable.setColumnFilter(field, null);
            if (statusEl) statusEl.textContent = 'Showing all rows';
          } else {
            activeDashboardTable.setColumnFilter(field, { type: 'set', values: [String(value)] });
            if (statusEl) statusEl.textContent = `Filtered to ${String(value)}`;
          }
        },
        applyTableRange() {},
        applyChartSelection(category) {
          activeDashboardChart?.setSelectedCategory(category);
        },
      });

      activeDashboardChart = new Chart(chartHost, {
        type: 'bar',
        xField: groupField,
        yField: 'budget',
        valueFormat: 'currency',
        data: chartData,
        onSelect: (ev) => sync.handleChartSelect(ev),
      });

      document.getElementById('sh-dash-clear-btn')?.addEventListener('click', () => {
        activeDashboardTable?.setColumnFilter(groupField, null);
        activeDashboardChart?.setSelectedCategory(null);
        if (statusEl) statusEl.textContent = 'Showing all rows';
      });

      if (codeEl) codeEl.textContent = buildDashboardSnippet();
    }
  }

  function renderSandbox(): void {
    renderControls();
    renderPreviewAndCode();
  }

  function selectSandboxTab(tab: HTMLButtonElement): void {
    const mode = tab.dataset.shSandboxTab as SandboxMode | undefined;
    if (!mode) return;
    sandboxMode = mode;
    sandboxTablist?.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn === tab));
    });
    renderSandbox();
  }

  wireTablistKeyboard(sandboxTablist, selectSandboxTab);

  copyMiniBtn?.addEventListener('click', () => {
    void copyWithFeedback(copyMiniBtn, codeEl?.textContent ?? '', 'Copy Code');
  });

  // 2-minute Quickstart switcher
  function renderQuickstart(): void {
    if (installCmdEl) {
      installCmdEl.textContent = INSTALL_COMMANDS[quickstartPkg][quickstartFw];
    }
    if (fwCodeEl) {
      fwCodeEl.textContent = QUICKSTART_SNIPPETS[quickstartPkg][quickstartFw];
    }
    document.querySelectorAll<HTMLButtonElement>('[data-sh-qs-pkg]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.shQsPkg === quickstartPkg);
    });
  }

  document.querySelectorAll<HTMLButtonElement>('[data-sh-qs-pkg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextPkg = btn.dataset.shQsPkg as QuickstartPkg | undefined;
      if (!nextPkg) return;
      quickstartPkg = nextPkg;
      renderQuickstart();
    });
  });

  wireTablistKeyboard(fwTablist, (tab) => {
    const nextFw = tab.dataset.shFw as QuickstartFw | undefined;
    if (!nextFw) return;
    quickstartFw = nextFw;
    fwTablist?.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn === tab));
    });
    renderQuickstart();
  });

  copyInstallBtn?.addEventListener('click', () => {
    void copyWithFeedback(copyInstallBtn, installCmdEl?.textContent ?? '', 'Copy');
  });

  copyFwBtn?.addEventListener('click', () => {
    void copyWithFeedback(copyFwBtn, fwCodeEl?.textContent ?? '', 'Copy Code');
  });

  // Building-block cards and doc links
  document.querySelectorAll<HTMLElement>('[data-sh-product]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const product = btn.dataset.shProduct;
      if (product) options.onNavigateProduct(product);
    });
  });

  document.querySelectorAll<HTMLElement>('[data-sh-doc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const docId = btn.dataset.shDoc;
      if (docId) options.onOpenDoc(docId);
    });
  });

  renderSandbox();
  renderQuickstart();

  return {
    refreshTheme() {
      activeChart?.resize();
      activeDashboardChart?.resize();
    },
  };
}
