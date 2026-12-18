import { DEMO_CODE_SNIPPETS } from './demo-code.js';
import type { UiComponentA11yDoc } from './ui-a11y-docs.js';
import {
  UI_FRAMEWORK_TARGETS,
  generateFrameworkQuickstart,
  getFrameworkApiSection,
  type UiFrameworkTarget,
} from './ui-framework-docs.js';

export type FrameworkTargetId = UiFrameworkTarget;

export interface FrameworkTargetMeta {
  id: FrameworkTargetId;
  label: string;
  installCmd: string;
  setupDocId: string | null;
}

export const INLINE_DOCS_BY_MOUNT_ID: Record<string, string[]> = {
  // Table (@pallattu/table)
  'standalone-table': ['table-api', 'table-columns-api'],
  'standalone-tree-table': ['table-rows-api', 'table-api'],
  'standalone-wide-table': ['table-columns-api', 'table-api'],
  'standalone-grouped-table': ['table-rows-api', 'table-api'],
  'standalone-stream-table': ['table-rows-api', 'table-workspace-api'],
  'standalone-remote-table': ['table-rows-api', 'table-api'],
  'standalone-custom-table': ['table-editing-api', 'table-columns-api'],
  'standalone-derived-table': ['table-columns-api', 'table-rows-api'],
  'standalone-pivot-table': ['table-rows-api', 'table-api'],
  'standalone-filters-headers-table': ['table-filtering-export-api', 'table-columns-api'],
  'standalone-rich-editors-table': ['table-editing-api', 'table-api'],
  'standalone-row-crud-table': ['table-editing-api', 'table-rows-api'],
  'standalone-workspace-table': ['table-workspace-api', 'table-filtering-export-api'],
  'standalone-conditional-format-table': ['table-filtering-export-api', 'table-workspace-api'],
  'standalone-spanning-table': ['table-columns-api', 'table-rows-api'],
  'standalone-range-chart-table': ['table-workspace-api', 'table-api'],

  // Charts (@pallattu/charts)
  'standalone-explorer': ['charts-interactivity-api', 'charts-annotations-export-api', 'charts-api'],
  'standalone-series-styling': ['charts-series-api', 'charts-axes-api'],
  'standalone-small-multiples': ['charts-interactivity-api', 'charts-series-api'],
  'standalone-intervals': ['charts-interactivity-api', 'charts-series-api'],
  'standalone-point-selection': ['charts-interactivity-api', 'charts-series-api'],
  'standalone-incremental': ['charts-interactivity-api', 'charts-series-api'],
  'standalone-canvas-plot': ['charts-interactivity-api', 'charts-series-api'],
  'standalone-funnel': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-treemap': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-stacked-area': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-bullet': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-gantt': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-gauge': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-radar': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-dumbbell': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-calendar-heatmap': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-candlestick': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-sunburst': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-sankey': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-geo-map': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-dense': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-waterfall': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-boxplot': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-heatmap': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-histogram': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-stacked': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-horizontal': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-horizontal-stacked': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-diverging-bar': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-scatter': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-donut': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-bubble': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-normalized': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-bar': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-area': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-pie': ['charts-api', 'charts-axes-api', 'charts-series-api'],
  'standalone-kpi': ['charts-api', 'charts-axes-api', 'charts-series-api'],

  // Transport (@pallattu/transport)
  'standalone-transport-cache': ['transport-cache-api', 'transport-adapters-api', 'transport-api'],
  'standalone-transport-dedupe': ['transport-middleware-api', 'transport-api'],
  'standalone-transport-retry': ['transport-middleware-api', 'transport-api'],
  'standalone-transport-stream': ['transport-streaming-api', 'transport-api'],

  // Ingest (@pallattu/ingest)
  'standalone-ingest-wizard': ['ingest-api', 'ingest-mapping-validation-api', 'ingest-commit-ui-api'],
  'standalone-ingest-headless': ['ingest-parsing-api', 'ingest-mapping-validation-api'],
  'standalone-ingest-wc': ['ingest-commit-ui-api', 'ingest-api'],

  // Schedule (@pallattu/schedule)
  'standalone-schedule-view': ['schedule-api', 'schedule-scale-layout-api', 'schedule-dependencies-api'],
  'standalone-schedule-wc': ['schedule-ui-wc-api', 'schedule-api'],

  // Flow (@pallattu/flow)
  'standalone-flow-canvas': ['flow-api', 'flow-layout-routing-api'],
  'standalone-flow-editor': ['flow-editor-api', 'flow-api'],
  'standalone-flow-shapes': ['flow-shapes-edges-api', 'flow-api'],
  'standalone-flow-dsl-flowchart': ['flow-dsl-api', 'flow-api'],
  'standalone-flow-dsl-state': ['flow-dsl-api', 'flow-api'],
  'standalone-flow-dsl-er': ['flow-dsl-api', 'flow-api'],
  'standalone-flow-class': ['flow-dsl-api', 'flow-api'],
  'standalone-flow-architecture': ['flow-dsl-api', 'flow-api'],
  'standalone-flow-mindmap': ['flow-dsl-api', 'flow-api'],
  'standalone-flow-sequence': ['flow-sequence-swimlane-api', 'flow-dsl-api'],
  'standalone-flow-swimlane': ['flow-sequence-swimlane-api', 'flow-dsl-api'],
  'standalone-flow-orgchart': ['flow-sequence-swimlane-api', 'flow-dsl-api'],
  'standalone-flow-gitgraph': ['flow-gitgraph-api'],
  'standalone-flow-timeline': ['flow-timeline-api'],
  'standalone-flow-journey': ['flow-journey-api'],
  'standalone-flow-c4': ['flow-c4-api'],
  'standalone-flow-deploy': ['flow-deploy-api'],
  'standalone-flow-packet': ['flow-packet-api'],
  'standalone-flow-bpmn': ['flow-bpmn-api'],
  'standalone-flow-req': ['flow-req-api'],
  'standalone-flow-quadrant': ['flow-quadrant-api'],
  'standalone-flow-usecase': ['flow-usecase-api'],
  'standalone-flow-activity': ['flow-activity-api'],
  'standalone-flow-component': ['flow-component-api'],
  'standalone-flow-object': ['flow-object-api'],
  'standalone-flow-package': ['flow-package-api'],
  'standalone-flow-timing': ['flow-timing-api'],
  'standalone-flow-communication': ['flow-communication-api'],
  'standalone-flow-interaction': ['flow-interaction-api'],
  'standalone-flow-composite': ['flow-composite-api'],
  'standalone-flow-profile': ['flow-profile-api'],
  'standalone-flow-markdown': ['flow-markdown-api'],
  'standalone-flow-wc': ['flow-ui-wc-api', 'flow-api'],

  // Query, Diff, Forms
  'standalone-query-builder': ['query-api', 'query-compilers-adapters-api'],
  'standalone-query-wc': ['query-api'],
  'standalone-diff-viewer': ['diff-api'],
  'standalone-diff-wc': ['diff-api'],
  'standalone-forms-wizard': ['forms-api'],
  'standalone-forms-wc': ['forms-api'],

  // Export (@pallattu/export)
  'standalone-export-panel': ['export-api', 'export-ui-deck-api'],
  'standalone-export-deck-adapter': ['export-ui-deck-api', 'export-api'],
  'standalone-export-wc': ['export-ui-deck-api', 'export-api'],
  'standalone-export-native-chart': ['export-pptx-pdf-api', 'export-api'],

  // Layout (@pallattu/layout)
  'standalone-layout': [],
};

interface ProductAdapterSpec {
  pkg: string;
  tsClass: string;
  optionsType: string;
  reactView: string;
  reactSubpath: string;
  vueView: string;
  vueSubpath: string;
  angularComponent: string;
  angularSelector: string;
  angularSubpath: string;
  svelteAction: string;
  svelteSubpath: string;
  wcTag: string;
  wcClass: string;
  wcRegister: string;
  sampleOptions: string;
  cssImport?: string;
}

const PRODUCT_ADAPTER_SPECS: Record<string, ProductAdapterSpec> = {
  studio: {
    pkg: '@pallattu/deck',
    tsClass: 'PallattuDeck',
    optionsType: 'DeckOptions',
    reactView: 'PallattuDeckView',
    reactSubpath: '@pallattu/react/deck',
    vueView: 'PallattuDeckView',
    vueSubpath: '@pallattu/vue/deck',
    angularComponent: 'PallattuDeckComponent',
    angularSelector: 'pallattu-deck-view',
    angularSubpath: '@pallattu/angular/deck',
    svelteAction: 'pallattuDeck',
    svelteSubpath: '@pallattu/svelte/deck',
    wcTag: 'pallattu-deck',
    wcClass: 'PallattuDeckElement',
    wcRegister: 'registerPallattuDeckElement',
    cssImport: "import '@pallattu/deck/style.css';\n",
    sampleOptions: `{
  mode: 'view',
  theme: 'light',
  datasets: [{ id: 'orders', rows: [{ region: 'North', revenue: 42000 }] }],
  config,
}`,
  },
  table: {
    pkg: '@pallattu/table',
    tsClass: 'PallattuTable',
    optionsType: 'TableOptions',
    reactView: 'PallattuTableView',
    reactSubpath: '@pallattu/react/table',
    vueView: 'PallattuTableView',
    vueSubpath: '@pallattu/vue/table',
    angularComponent: 'PallattuTableComponent',
    angularSelector: 'pallattu-table-view',
    angularSubpath: '@pallattu/angular/table',
    svelteAction: 'pallattuTable',
    svelteSubpath: '@pallattu/svelte/table',
    wcTag: 'pallattu-table',
    wcClass: 'PallattuTableElement',
    wcRegister: 'registerPallattuTableElement',
    cssImport: "import '@pallattu/table/style.css';\n",
    sampleOptions: `{
  rows: [{ id: '1', account: 'Northwind', arr: 142000, status: 'Active' }],
  columns: [
    { key: 'account', label: 'Account', sortable: true },
    { key: 'arr', label: 'ARR', type: 'currency', sortable: true },
    { key: 'status', label: 'Status' },
  ],
  searchable: true,
}`,
  },
  charts: {
    pkg: '@pallattu/charts',
    tsClass: 'PallattuChart',
    optionsType: 'ChartOptions',
    reactView: 'PallattuChartView',
    reactSubpath: '@pallattu/react/charts',
    vueView: 'PallattuChartView',
    vueSubpath: '@pallattu/vue/charts',
    angularComponent: 'PallattuChartComponent',
    angularSelector: 'pallattu-chart-view',
    angularSubpath: '@pallattu/angular/charts',
    svelteAction: 'pallattuChart',
    svelteSubpath: '@pallattu/svelte/charts',
    wcTag: 'pallattu-chart',
    wcClass: 'PallattuChartElement',
    wcRegister: 'registerPallattuChartElement',
    sampleOptions: `{
  type: 'bar',
  xField: 'quarter',
  yField: 'revenue',
  valueFormat: 'currency',
  data: [
    { quarter: 'Q1', revenue: 120000 },
    { quarter: 'Q2', revenue: 158000 },
  ],
}`,
  },
  ingest: {
    pkg: '@pallattu/ingest',
    tsClass: 'PallattuIngestWizard',
    optionsType: 'IngestWizardOptions',
    reactView: 'PallattuIngestView',
    reactSubpath: '@pallattu/react/ingest',
    vueView: 'PallattuIngestView',
    vueSubpath: '@pallattu/vue/ingest',
    angularComponent: 'PallattuIngestComponent',
    angularSelector: 'pallattu-ingest-view',
    angularSubpath: '@pallattu/angular/ingest',
    svelteAction: 'pallattuIngest',
    svelteSubpath: '@pallattu/svelte/ingest',
    wcTag: 'pallattu-ingest',
    wcClass: 'PallattuIngestElement',
    wcRegister: 'registerPallattuIngestElement',
    sampleOptions: `{
  schema: {
    fields: [
      { key: 'account', type: 'string', required: true },
      { key: 'mrr', type: 'number', min: 0 },
    ],
  },
  onCommitChunk: async ({ rows }) => saveBatch(rows),
}`,
  },
  schedule: {
    pkg: '@pallattu/schedule',
    tsClass: 'PallattuSchedule',
    optionsType: 'ScheduleOptions',
    reactView: 'PallattuScheduleView',
    reactSubpath: '@pallattu/react/schedule',
    vueView: 'PallattuScheduleView',
    vueSubpath: '@pallattu/vue/schedule',
    angularComponent: 'PallattuScheduleComponent',
    angularSelector: 'pallattu-schedule-view',
    angularSubpath: '@pallattu/angular/schedule',
    svelteAction: 'pallattuSchedule',
    svelteSubpath: '@pallattu/svelte/schedule',
    wcTag: 'pallattu-schedule',
    wcClass: 'PallattuScheduleElement',
    wcRegister: 'registerPallattuScheduleElement',
    sampleOptions: `{
  resources: [{ id: 'eng', label: 'Platform Team' }],
  tasks: [
    {
      id: 't1',
      resourceId: 'eng',
      title: 'API Rollout',
      start: '2026-04-06T00:00:00Z',
      end: '2026-04-12T00:00:00Z',
      progress: 65,
    },
  ],
}`,
  },
  flow: {
    pkg: '@pallattu/flow',
    tsClass: 'PallattuFlow',
    optionsType: 'FlowOptions',
    reactView: 'PallattuFlowView',
    reactSubpath: '@pallattu/react/flow',
    vueView: 'PallattuFlowView',
    vueSubpath: '@pallattu/vue/flow',
    angularComponent: 'PallattuFlowComponent',
    angularSelector: 'pallattu-flow-view',
    angularSubpath: '@pallattu/angular/flow',
    svelteAction: 'pallattuFlow',
    svelteSubpath: '@pallattu/svelte/flow',
    wcTag: 'pallattu-flow',
    wcClass: 'PallattuFlowElement',
    wcRegister: 'registerPallattuFlowElement',
    sampleOptions: `{
  nodes: [
    { id: 'ingest', label: 'Ingest', x: 40, y: 80, ports: [{ id: 'out', direction: 'out' }] },
    { id: 'warehouse', label: 'Warehouse', x: 300, y: 80, ports: [{ id: 'in', direction: 'in' }] },
  ],
  edges: [{ id: 'e1', sourceNodeId: 'ingest', sourcePortId: 'out', targetNodeId: 'warehouse', targetPortId: 'in' }],
}`,
  },
  query: {
    pkg: '@pallattu/query',
    tsClass: 'PallattuQueryBuilder',
    optionsType: 'QueryBuilderOptions',
    reactView: 'PallattuQueryView',
    reactSubpath: '@pallattu/react/query',
    vueView: 'PallattuQueryView',
    vueSubpath: '@pallattu/vue/query',
    angularComponent: 'PallattuQueryComponent',
    angularSelector: 'pallattu-query-view',
    angularSubpath: '@pallattu/angular/query',
    svelteAction: 'pallattuQuery',
    svelteSubpath: '@pallattu/svelte/query',
    wcTag: 'pallattu-query',
    wcClass: 'PallattuQueryElement',
    wcRegister: 'registerPallattuQueryElement',
    sampleOptions: `{
  fields: [
    { name: 'region', label: 'Region', type: 'string' },
    { name: 'arr', label: 'ARR', type: 'number' },
  ],
  onChange: ({ root }) => console.log('Query AST:', root),
}`,
  },
  diff: {
    pkg: '@pallattu/diff',
    tsClass: 'PallattuDiffViewer',
    optionsType: 'DiffViewerOptions',
    reactView: 'PallattuDiffView',
    reactSubpath: '@pallattu/react/diff',
    vueView: 'PallattuDiffView',
    vueSubpath: '@pallattu/vue/diff',
    angularComponent: 'PallattuDiffComponent',
    angularSelector: 'pallattu-diff-view',
    angularSubpath: '@pallattu/angular/diff',
    svelteAction: 'pallattuDiff',
    svelteSubpath: '@pallattu/svelte/diff',
    wcTag: 'pallattu-diff',
    wcClass: 'PallattuDiffElement',
    wcRegister: 'registerPallattuDiffElement',
    sampleOptions: `{
  before: { plan: 'Pro', seats: 12 },
  after: { plan: 'Enterprise', seats: 25 },
  allowReviewDecisions: true,
}`,
  },
  forms: {
    pkg: '@pallattu/forms',
    tsClass: 'PallattuForm',
    optionsType: 'FormOptions',
    reactView: 'PallattuFormView',
    reactSubpath: '@pallattu/react/forms',
    vueView: 'PallattuFormView',
    vueSubpath: '@pallattu/vue/forms',
    angularComponent: 'PallattuFormComponent',
    angularSelector: 'pallattu-form-view',
    angularSubpath: '@pallattu/angular/forms',
    svelteAction: 'pallattuForm',
    svelteSubpath: '@pallattu/svelte/forms',
    wcTag: 'pallattu-form',
    wcClass: 'PallattuFormElement',
    wcRegister: 'registerPallattuFormElement',
    sampleOptions: `{
  schema: {
    title: 'Workspace Setup',
    fields: [
      { id: 'orgName', label: 'Organization Name', type: 'text', required: true },
      { id: 'region', label: 'Data Region', type: 'select', options: [{ label: 'US', value: 'us' }] },
    ],
  },
  onSubmit: ({ values }) => console.log('Submitted:', values),
}`,
  },
  export: {
    pkg: '@pallattu/export',
    tsClass: 'PallattuExportPanel',
    optionsType: 'PallattuExportPanelOptions',
    reactView: '',
    reactSubpath: '',
    vueView: '',
    vueSubpath: '',
    angularComponent: '',
    angularSelector: '',
    angularSubpath: '',
    svelteAction: 'pallattuExport',
    svelteSubpath: '@pallattu/svelte/export',
    wcTag: 'pallattu-export',
    wcClass: 'PallattuExportElement',
    wcRegister: 'registerPallattuExportElement',
    sampleOptions: `{
  defaultFormat: 'pptx',
  onExport: (format) => console.log('Export requested:', format),
}`,
  },
};

export function getProductFrameworkTargets(product: string): ReadonlyArray<FrameworkTargetMeta> {
  if (product === 'ui') {
    return UI_FRAMEWORK_TARGETS;
  }
  if (product === 'transport') {
    return [{ id: 'typescript', label: 'TypeScript', installCmd: 'npm i @pallattu/transport', setupDocId: null }];
  }
  if (product === 'layout') {
    return [{ id: 'typescript', label: 'TypeScript', installCmd: 'npm i @pallattu/layout', setupDocId: null }];
  }
  if (product === 'export') {
    return [
      { id: 'typescript', label: 'TypeScript', installCmd: 'npm i @pallattu/export', setupDocId: null },
      { id: 'svelte', label: 'Svelte', installCmd: 'npm i @pallattu/svelte @pallattu/export', setupDocId: null },
      { id: 'web-component', label: 'Web Component', installCmd: 'npm i @pallattu/export', setupDocId: null },
    ];
  }

  const pkg = PRODUCT_ADAPTER_SPECS[product]?.pkg ?? `@pallattu/${product}`;
  return [
    { id: 'typescript', label: 'TypeScript', installCmd: `npm i ${pkg}`, setupDocId: null },
    { id: 'react', label: 'React', installCmd: `npm i @pallattu/react ${pkg}`, setupDocId: `${product}-react` },
    { id: 'vue', label: 'Vue', installCmd: `npm i @pallattu/vue ${pkg}`, setupDocId: `${product}-vue` },
    { id: 'angular', label: 'Angular', installCmd: `npm i @pallattu/angular ${pkg}`, setupDocId: `${product}-angular` },
    { id: 'svelte', label: 'Svelte', installCmd: `npm i @pallattu/svelte ${pkg}`, setupDocId: `${product}-svelte` },
    { id: 'web-component', label: 'Web Component', installCmd: `npm i ${pkg}`, setupDocId: `${product}-web-component` },
  ];
}

export function resolveProductFramework(product: string, preferred: FrameworkTargetId): FrameworkTargetId {
  const targets = getProductFrameworkTargets(product);
  if (targets.some((t) => t.id === preferred)) return preferred;
  return targets[0]?.id ?? 'typescript';
}

export function generateProductQuickstart(
  product: string,
  mountId: string,
  preferredFramework: FrameworkTargetId
): { label: string; code: string; installCmd: string } {
  if (product === 'ui') {
    return generateFrameworkQuickstart(mountId, preferredFramework);
  }

  const targets = getProductFrameworkTargets(product);
  const framework = resolveProductFramework(product, preferredFramework);
  const targetMeta = targets.find((t) => t.id === framework) ?? targets[0]!;
  const snippet = DEMO_CODE_SNIPPETS[mountId];

  if (mountId === 'standalone-flow-editor') {
    if (framework === 'web-component') {
      return {
        label: 'Web Component',
        installCmd: targetMeta.installCmd,
        code: `import { registerPallattuFlowEditorElement, type PallattuFlowEditorOptions } from '@pallattu/flow/editor';

registerPallattuFlowEditorElement();

const el = document.querySelector<HTMLElement & { options: PallattuFlowEditorOptions }>('pallattu-flow-editor')!;
el.options = {
  theme: 'light',
  editable: true,
  nodes: [{ id: 'n1', label: 'Start', x: 80, y: 120 }],
  edges: [],
};`,
      };
    }
    if (framework === 'typescript') {
      return {
        label: 'TypeScript',
        installCmd: targetMeta.installCmd,
        code:
          snippet?.ts ??
          `import { PallattuFlowEditor } from '@pallattu/flow/editor';

const editor = new PallattuFlowEditor('#host', {
  theme: 'light',
  editable: true,
  showMinimap: true,
  snapToGrid: true,
});`,
      };
    }
  }

  if (framework === 'typescript' && snippet?.ts) {
    return {
      label: 'TypeScript',
      installCmd: targetMeta.installCmd,
      code: snippet.ts,
    };
  }

  if (framework === 'react' && snippet?.react) {
    return {
      label: 'React (TSX)',
      installCmd: targetMeta.installCmd,
      code: snippet.react,
    };
  }

  const spec = PRODUCT_ADAPTER_SPECS[product];
  if (!spec) {
    return {
      label: targetMeta.label,
      installCmd: targetMeta.installCmd,
      code: snippet?.ts ?? `// Configure ${mountId} from ${targetMeta.installCmd}`,
    };
  }

  if (framework === 'typescript') {
    return {
      label: 'TypeScript',
      installCmd: targetMeta.installCmd,
      code: `${spec.cssImport ?? ''}import { ${spec.tsClass}, type ${spec.optionsType} } from '${spec.pkg}';

const options: ${spec.optionsType} = ${spec.sampleOptions};

const instance = new ${spec.tsClass}('#host', options);`,
    };
  }

  if (framework === 'react') {
    return {
      label: 'React (TSX)',
      installCmd: targetMeta.installCmd,
      code: `${spec.cssImport ?? ''}import { useRef } from 'react';
import { ${spec.reactView} } from '${spec.reactSubpath}';
import type { ${spec.tsClass}, ${spec.optionsType} } from '${spec.pkg}';

export function Example() {
  const ref = useRef<${spec.tsClass} | null>(null);
  const options: ${spec.optionsType} = ${spec.sampleOptions};

  return <${spec.reactView} ref={ref} {...options} />;
}`,
    };
  }

  if (framework === 'vue') {
    return {
      label: 'Vue 3 (SFC)',
      installCmd: targetMeta.installCmd,
      code: `<script setup lang="ts">
${spec.cssImport ? `${spec.cssImport.trim()}\n` : ''}import { ${spec.vueView} } from '${spec.vueSubpath}';
import type { ${spec.optionsType} } from '${spec.pkg}';

const options: ${spec.optionsType} = ${spec.sampleOptions};
</script>

<template>
  <${spec.vueView} :options="options" />
</template>`,
    };
  }

  if (framework === 'angular') {
    return {
      label: 'Angular',
      installCmd: targetMeta.installCmd,
      code: `import { Component } from '@angular/core';
import { ${spec.angularComponent} } from '${spec.angularSubpath}';
import type { ${spec.optionsType} } from '${spec.pkg}';

@Component({
  selector: 'app-example',
  standalone: true,
  imports: [${spec.angularComponent}],
  template: '<${spec.angularSelector} [options]="options"></${spec.angularSelector}>',
})
export class ExampleComponent {
  readonly options: ${spec.optionsType} = ${spec.sampleOptions};
}`,
    };
  }

  if (framework === 'svelte') {
    return {
      label: 'Svelte',
      installCmd: targetMeta.installCmd,
      code: `<script lang="ts">
${spec.cssImport ? `  ${spec.cssImport.trim()}\n` : ''}  import { ${spec.svelteAction} } from '${spec.svelteSubpath}';
  import type { ${spec.optionsType} } from '${spec.pkg}';

  const options: ${spec.optionsType} = ${spec.sampleOptions};
</script>

<div use:${spec.svelteAction}={options} />`,
    };
  }

  return {
    label: 'Web Component',
    installCmd: targetMeta.installCmd,
    code: `${spec.cssImport ?? ''}import { ${spec.wcRegister}, type ${spec.optionsType} } from '${spec.pkg}';

${spec.wcRegister}();

const el = document.querySelector<HTMLElement & { options: ${spec.optionsType} }>('${spec.wcTag}')!;
el.options = ${spec.sampleOptions};`,
  };
}

export function getProductFrameworkApiSection(
  product: string,
  mountId: string,
  preferredFramework: FrameworkTargetId
): {
  heading: string;
  importStatement: string;
  companionNote?: string;
  rows: Array<{ name: string; type: string; description: string }>;
} {
  if (product === 'ui') {
    return getFrameworkApiSection(mountId, preferredFramework);
  }

  const framework = resolveProductFramework(product, preferredFramework);

  if (product === 'layout') {
    return {
      heading: 'TypeScript Layout & Grid Interaction API',
      importStatement: `import { compactLayout, moveLayoutItem, resolveCollisions, GridInteractionController } from '@pallattu/layout';`,
      rows: [
        {
          name: 'new GridInteractionController(container, options)',
          type: '(container: HTMLElement, options: GridInteractionOptions) => GridInteractionController',
          description: 'Zero-dependency Pointer Events drag and resize controller with keyboard nudge and focus preservation.',
        },
        {
          name: 'moveLayoutItem(items, id, x, y, cols)',
          type: '(items: LayoutItem[], id: string, x: number, y: number, cols: number) => LayoutItem[]',
          description: 'Pure grid collision solver and vertical compactor safe to run in workers or SSR.',
        },
        {
          name: 'compactLayout(items, cols)',
          type: '(items: LayoutItem[], cols: number) => LayoutItem[]',
          description: 'Deterministic top-down compaction without overlaps across desktop, tablet, and mobile breakpoints.',
        },
      ],
    };
  }

  if (product === 'transport') {
    return {
      heading: 'TypeScript Fetch Middleware & Stream API',
      importStatement: `import { createTransport, withCache, withDedupe, withRetry, readSseEvents } from '@pallattu/transport';`,
      rows: [
        {
          name: 'createTransport(middlewares)',
          type: '(middlewares: TransportMiddleware[]) => TransportClient',
          description: 'Composes caching, deduplication, timeout, and backoff retry around native fetch.',
        },
        {
          name: 'withCache(options) / withDedupe() / withRetry(options)',
          type: 'TransportMiddleware factories',
          description: 'Configure stale-while-revalidate caching, in-flight request coalescing, and jittered retry policy.',
        },
        {
          name: 'readSseEvents(response) / readNdjsonStream(response)',
          type: 'AsyncIterable<StreamChunk>',
          description: 'Typed streaming helpers supporting AbortSignal cancellation cleanly across browsers and Node.',
        },
      ],
    };
  }

  if (mountId === 'standalone-flow-editor' && (framework === 'typescript' || framework === 'web-component')) {
    if (framework === 'web-component') {
      return {
        heading: 'Web Component (<pallattu-flow-editor>)',
        importStatement: `import { PallattuFlowEditorElement, registerPallattuFlowEditorElement } from '@pallattu/flow/editor';`,
        rows: [
          {
            name: 'registerPallattuFlowEditorElement(tagName?)',
            type: "(tagName?: string) => void",
            description: 'SSR-safe custom element registration for <pallattu-flow-editor>.',
          },
          {
            name: 'el.options',
            type: 'PallattuFlowEditorOptions',
            description: 'Updates nodes, edges, theme, minimap, and palette properties.',
          },
          {
            name: 'editor-change / selection-change',
            type: 'CustomEvent',
            description: 'Dispatched when graph edits, undo/redo, or selection changes occur.',
          },
        ],
      };
    }
    return {
      heading: 'TypeScript Visual Flow Editor API',
      importStatement: `import { PallattuFlowEditor, type PallattuFlowEditorOptions } from '@pallattu/flow/editor';`,
      rows: [
        {
          name: 'new PallattuFlowEditor(container, options)',
          type: '(container: HTMLElement | string, options: PallattuFlowEditorOptions) => PallattuFlowEditor',
          description: 'Mounts the full toolbar, shape palette, DSL pane, inspector, and interactive canvas.',
        },
        {
          name: 'editor.update(nextOptions)',
          type: '(nextOptions: Partial<PallattuFlowEditorOptions>) => void',
          description: 'Updates editor options or graph state cleanly in place.',
        },
        {
          name: 'editor.destroy()',
          type: '() => void',
          description: 'Detaches listeners and cleans up observers.',
        },
      ],
    };
  }

  const spec = PRODUCT_ADAPTER_SPECS[product]!;

  if (framework === 'typescript') {
    return {
      heading: `TypeScript Controller API (${spec.pkg})`,
      importStatement: `import { ${spec.tsClass}, type ${spec.optionsType} } from '${spec.pkg}';`,
      rows: [
        {
          name: `new ${spec.tsClass}(container, options)`,
          type: `(container: HTMLElement | string, options: ${spec.optionsType}) => ${spec.tsClass}`,
          description: 'Mounts the standalone instance into a DOM element or selector and injects scoped styles.',
        },
        {
          name: 'instance.update(nextOptions)',
          type: `(nextOptions: Partial<${spec.optionsType}>) => void`,
          description: 'Updates data, configuration, or theme in place without tearing down host listeners.',
        },
        {
          name: 'instance.destroy()',
          type: '() => void',
          description: 'Releases all DOM listeners, ResizeObservers, timers, and sub-views.',
        },
      ],
    };
  }

  if (framework === 'react') {
    return {
      heading: `React Component API (${spec.reactSubpath})`,
      importStatement: `import { ${spec.reactView}, type ${spec.tsClass} } from '${spec.reactSubpath}';`,
      rows: [
        {
          name: `<${spec.reactView} /> props`,
          type: `${spec.optionsType} & { className?: string; style?: CSSProperties }`,
          description: `Accepts all ${spec.optionsType} properties and event callbacks directly as JSX props.`,
        },
        {
          name: 'ref',
          type: `Ref<${spec.tsClass} | null>`,
          description: `Forwards the underlying ${spec.tsClass} controller instance for imperative methods.`,
        },
        {
          name: 'SSR & Cleanup',
          type: 'useEffect lifecycle',
          description: 'Renders a safe placeholder div on server renderToString and cleans up automatically on unmount.',
        },
      ],
    };
  }

  if (framework === 'vue') {
    return {
      heading: `Vue 3 Component API (${spec.vueSubpath})`,
      importStatement: `import { ${spec.vueView} } from '${spec.vueSubpath}';`,
      rows: [
        {
          name: ':options',
          type: spec.optionsType,
          description: `Reactive configuration prop watched and synchronized with ${spec.tsClass}.update().`,
        },
        {
          name: ':className / :style',
          type: 'string / CSSProperties',
          description: 'Forwarded cleanly to the host wrapper element.',
        },
        {
          name: 'getInstance()',
          type: `() => ${spec.tsClass} | null`,
          description: 'Exposed via template ref for imperative API access after mount.',
        },
      ],
    };
  }

  if (framework === 'angular') {
    return {
      heading: `Angular Standalone Component (${spec.angularSubpath})`,
      importStatement: `import { ${spec.angularComponent} } from '${spec.angularSubpath}';`,
      rows: [
        {
          name: `<${spec.angularSelector}>`,
          type: 'Standalone OnPush @Component',
          description: 'Import directly into any Angular component imports array without an NgModule.',
        },
        {
          name: '[options]',
          type: spec.optionsType,
          description: 'Bound input runs pointer and resize listeners outside NgZone for smooth frame rates.',
        },
        {
          name: 'getInstance()',
          type: `() => ${spec.tsClass} | null`,
          description: 'Returns the underlying controller via @ViewChild.',
        },
      ],
    };
  }

  if (framework === 'svelte') {
    return {
      heading: `Svelte Action API (${spec.svelteSubpath})`,
      importStatement: `import { ${spec.svelteAction} } from '${spec.svelteSubpath}';`,
      rows: [
        {
          name: `use:${spec.svelteAction}`,
          type: `(node: HTMLElement, params: ${spec.optionsType} & { onInstance?: (inst) => void }) => ActionReturn`,
          description: 'SSR-safe Svelte use-action that no-ops when document is unavailable.',
        },
        {
          name: 'update(nextParams)',
          type: 'Svelte lifecycle hook',
          description: 'Reconciles reactive state and callbacks cleanly on Svelte updates.',
        },
        {
          name: 'onInstance',
          type: `(instance: ${spec.tsClass} | null) => void`,
          description: 'Delivers the mounted instance on creation and null on destroy.',
        },
      ],
    };
  }

  return {
    heading: `Custom Element (<${spec.wcTag}>)`,
    importStatement: `import { ${spec.wcClass}, ${spec.wcRegister} } from '${spec.pkg}';`,
    rows: [
      {
        name: `${spec.wcRegister}(tagName?)`,
        type: '(tagName?: string) => void',
        description: `Safely registers <${spec.wcTag}> once; safe no-op during SSR.`,
      },
      {
        name: 'el.options',
        type: spec.optionsType,
        description: 'Property setter mounting or updating the inner controller when connected.',
      },
      {
        name: 'Lifecycle & Attributes',
        type: 'connectedCallback / disconnectedCallback',
        description: 'Preserves attributes and cleans up observers cleanly on DOM removal.',
      },
    ],
  };
}
