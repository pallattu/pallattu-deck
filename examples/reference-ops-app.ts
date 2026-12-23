import { Chart, createChartTableSyncAdapter } from '@pallattu/charts';
import { Export, createExportDocument } from '@pallattu/export';
import { Ingest, parseDelimitedText, type IngestSchema } from '@pallattu/ingest';
import { Query, QUERY_SCHEMA_VERSION, type QueryAst, type QueryFieldSchema } from '@pallattu/query';
import { Table } from '@pallattu/table';
import { AppShell, Command, injectUiStyles } from '@pallattu/ui';

interface OpsAccountRow {
  id: string;
  account: string;
  region: 'North' | 'South' | 'East' | 'West';
  tier: 'Enterprise' | 'Growth';
  arr: number;
  status: 'Active' | 'Pending' | 'Approved';
}

const INITIAL_ROWS: OpsAccountRow[] = [
  { id: 'ACC-101', account: 'Northwind Bio', region: 'North', tier: 'Enterprise', arr: 184000, status: 'Active' },
  { id: 'ACC-102', account: 'Helios Cloud', region: 'West', tier: 'Enterprise', arr: 142000, status: 'Pending' },
  { id: 'ACC-103', account: 'Kestrel Labs', region: 'East', tier: 'Growth', arr: 78500, status: 'Active' },
  { id: 'ACC-104', account: 'Verve Health', region: 'South', tier: 'Growth', arr: 64200, status: 'Pending' },
  { id: 'ACC-105', account: 'Cedar Freight', region: 'North', tier: 'Enterprise', arr: 215000, status: 'Active' },
  { id: 'ACC-106', account: 'Beacon Energy', region: 'East', tier: 'Enterprise', arr: 168000, status: 'Pending' },
  { id: 'ACC-107', account: 'Solstice Retail', region: 'West', tier: 'Growth', arr: 59000, status: 'Active' },
  { id: 'ACC-108', account: 'Meridian Grid', region: 'South', tier: 'Enterprise', arr: 132000, status: 'Active' },
];

const OPS_QUERY_SCHEMA: QueryFieldSchema[] = [
  {
    name: 'region',
    label: 'Region',
    type: 'enum',
    options: [
      { value: 'North', label: 'North' },
      { value: 'South', label: 'South' },
      { value: 'East', label: 'East' },
      { value: 'West', label: 'West' },
    ],
  },
  {
    name: 'tier',
    label: 'Tier',
    type: 'enum',
    options: [
      { value: 'Enterprise', label: 'Enterprise' },
      { value: 'Growth', label: 'Growth' },
    ],
  },
  { name: 'arr', label: 'ARR ($)', type: 'number' },
  {
    name: 'status',
    label: 'Status',
    type: 'enum',
    options: [
      { value: 'Active', label: 'Active' },
      { value: 'Pending', label: 'Pending' },
      { value: 'Approved', label: 'Approved' },
    ],
  },
];

const OPS_INGEST_SCHEMA: IngestSchema = {
  fields: [
    { key: 'id', label: 'Account ID', type: 'string', required: true },
    { key: 'account', label: 'Account', type: 'string', required: true },
    {
      key: 'region',
      label: 'Region',
      type: 'enum',
      required: true,
      enumValues: ['North', 'South', 'East', 'West'],
      caseInsensitiveEnum: true,
    },
    {
      key: 'tier',
      label: 'Tier',
      type: 'enum',
      required: true,
      enumValues: ['Enterprise', 'Growth'],
      caseInsensitiveEnum: true,
    },
    { key: 'arr', label: 'ARR', type: 'number', required: true, min: 0 },
    {
      key: 'status',
      label: 'Status',
      type: 'enum',
      enumValues: ['Active', 'Pending', 'Approved'],
      caseInsensitiveEnum: true,
    },
  ],
};

const SAMPLE_IMPORT_CSV = [
  'id,account,region,tier,arr,status',
  'ACC-109,Harbor Logistics,North,Enterprise,196000,Pending',
  'ACC-110,Summit Transit,West,Growth,88000,Active',
].join('\n');

function emptyAst(): QueryAst {
  return {
    schemaVersion: QUERY_SCHEMA_VERSION,
    root: { id: 'ops-root', kind: 'group', combinator: 'and', children: [] },
  };
}

function buildChartData(rows: OpsAccountRow[]): Array<{ region: string; Enterprise: number; Growth: number }> {
  const byRegion = new Map<string, { region: string; Enterprise: number; Growth: number }>();
  for (const region of ['North', 'South', 'East', 'West']) {
    byRegion.set(region, { region, Enterprise: 0, Growth: 0 });
  }
  for (const row of rows) {
    const entry = byRegion.get(row.region) ?? { region: row.region, Enterprise: 0, Growth: 0 };
    entry[row.tier] += row.arr;
    byRegion.set(row.region, entry);
  }
  return Array.from(byRegion.values());
}

function buildExportDoc(rows: OpsAccountRow[]) {
  const totalArr = rows.reduce((sum, r) => sum + r.arr, 0);
  const enterpriseCount = rows.filter((r) => r.tier === 'Enterprise').length;
  const approvedCount = rows.filter((r) => r.status === 'Approved').length;
  return createExportDocument({
    title: 'Operations Account Review',
    subtitle: 'Generated from Reference Operations App',
    createdAt: '2026-12-23T12:00:00Z',
    page: { pdfSize: 'letter', slideAspect: '16:9', showPageNumbers: true, footerText: 'Pallattu Ops' },
    sections: [
      {
        title: 'Filtered Portfolio Summary',
        blocks: [
          {
            type: 'kpiRow',
            items: [
              { label: 'Accounts', value: String(rows.length) },
              { label: 'Total ARR', value: `$${totalArr.toLocaleString()}` },
              { label: 'Enterprise', value: String(enterpriseCount) },
              { label: 'Approved', value: String(approvedCount) },
            ],
          },
          {
            type: 'table',
            columns: [
              { key: 'account', label: 'Account' },
              { key: 'region', label: 'Region' },
              { key: 'tier', label: 'Tier' },
              { key: 'arr', label: 'ARR' },
              { key: 'status', label: 'Status' },
            ],
            rows: rows.map((r) => ({
              account: r.account,
              region: r.region,
              tier: r.tier,
              arr: `$${r.arr.toLocaleString()}`,
              status: r.status,
            })),
          },
        ],
      },
    ],
  });
}

let initialized = false;

export function initReferenceOpsApp(): void {
  const host = document.getElementById('standalone-reference-ops-app');
  if (!host || initialized || host.dataset.mounted === 'true') return;
  initialized = true;
  host.dataset.mounted = 'true';

  injectUiStyles(document);

  let allRows: OpsAccountRow[] = INITIAL_ROWS.map((r) => ({ ...r }));
  let activeView: 'overview' | 'import' | 'export' = 'overview';
  let chartRegionFilter: string | null = null;

  const workspaceEl = document.createElement('div');
  workspaceEl.className = 'ref-ops-workspace';
  workspaceEl.innerHTML = `
    <div class="ref-ops-toolbar">
      <span id="ref-ops-status" class="ref-ops-status" role="status">Showing ${allRows.length} accounts · Total ARR $${allRows.reduce((s, r) => s + r.arr, 0).toLocaleString()}</span>
      <div id="ref-ops-command-mount"></div>
    </div>
    <div id="ref-ops-view-overview" class="ref-ops-view">
      <div class="ref-ops-panel">
        <div class="ref-ops-panel-head">Filter Rules (<code>@pallattu/query</code>)</div>
        <div id="ref-ops-query-mount"></div>
      </div>
      <div class="ref-ops-grid">
        <div class="ref-ops-panel">
          <div class="ref-ops-panel-head">Accounts Grid (<code>@pallattu/table</code>)</div>
          <div id="ref-ops-table-mount" style="height:290px;"></div>
        </div>
        <div class="ref-ops-panel">
          <div class="ref-ops-panel-head">ARR by Region &amp; Tier (<code>@pallattu/charts</code>)</div>
          <div id="ref-ops-chart-mount" style="height:290px;"></div>
        </div>
      </div>
    </div>
    <div id="ref-ops-view-import" class="ref-ops-view" hidden>
      <div class="ref-ops-panel">
        <div class="ref-ops-panel-head">
          <span>CSV Account Import (<code>@pallattu/ingest</code>)</span>
          <button type="button" id="ref-ops-load-sample-csv" class="demo-btn primary">Load Sample CSV</button>
        </div>
        <div id="ref-ops-ingest-mount"></div>
      </div>
    </div>
    <div id="ref-ops-view-export" class="ref-ops-view" hidden>
      <div class="ref-ops-panel">
        <div class="ref-ops-panel-head">Export Snapshot (<code>@pallattu/export</code>)</div>
        <div id="ref-ops-export-mount"></div>
      </div>
    </div>
  `;

  const attachWorkspace = (): void => {
    const slot = host.querySelector<HTMLElement>('.pui-shell-main');
    if (slot && workspaceEl.parentElement !== slot) {
      slot.replaceChildren(workspaceEl);
    }
  };

  let query!: Query;
  let table!: Table;
  let chart!: Chart;
  let exportWidget!: Export;
  let ingestMounted = false;
  let exportMounted = false;

  const statusEl = workspaceEl.querySelector<HTMLElement>('#ref-ops-status')!;
  const viewEls: Record<'overview' | 'import' | 'export', HTMLElement> = {
    overview: workspaceEl.querySelector<HTMLElement>('#ref-ops-view-overview')!,
    import: workspaceEl.querySelector<HTMLElement>('#ref-ops-view-import')!,
    export: workspaceEl.querySelector<HTMLElement>('#ref-ops-view-export')!,
  };

  const getFilteredRows = (): OpsAccountRow[] => {
    const queryMatched = query ? (query.evaluate(allRows) as OpsAccountRow[]) : allRows;
    return chartRegionFilter ? queryMatched.filter((r) => r.region === chartRegionFilter) : queryMatched;
  };

  const syncData = (): void => {
    const filtered = getFilteredRows();
    const totalArr = filtered.reduce((sum, r) => sum + r.arr, 0);
    statusEl.textContent =
      `Showing ${filtered.length} of ${allRows.length} accounts · Total ARR $${totalArr.toLocaleString()}` +
      (chartRegionFilter ? ` · Region: ${chartRegionFilter}` : '');
    table.update({ rows: filtered });
    chart.update({ data: buildChartData(query.evaluate(allRows) as OpsAccountRow[]) });
    if (exportMounted) {
      exportWidget.update({ document: buildExportDoc(filtered) });
    }
  };

  const switchView = (next: 'overview' | 'import' | 'export', syncNavHighlight = true): void => {
    activeView = next;
    viewEls.overview.hidden = next !== 'overview';
    viewEls.import.hidden = next !== 'import';
    viewEls.export.hidden = next !== 'export';
    attachWorkspace();

    if (syncNavHighlight) {
      host.querySelectorAll<HTMLElement>('[data-pui-nav-id]').forEach((el) => {
        if (el.getAttribute('data-pui-nav-id') === next) el.setAttribute('aria-current', 'page');
        else el.removeAttribute('aria-current');
      });
    }

    if (next === 'import' && !ingestMounted) {
      ingestMounted = true;
      new Ingest(workspaceEl.querySelector<HTMLElement>('#ref-ops-ingest-mount')!, {
        schema: OPS_INGEST_SCHEMA,
        onUploadChunk: async (chunk) => {
          const added: OpsAccountRow[] = chunk.map((r) => ({
            id: String(r.id ?? `ACC-${Date.now()}`),
            account: String(r.account ?? 'New Account'),
            region: (['North', 'South', 'East', 'West'].includes(String(r.region)) ? String(r.region) : 'North') as OpsAccountRow['region'],
            tier: (String(r.tier) === 'Growth' ? 'Growth' : 'Enterprise') as OpsAccountRow['tier'],
            arr: Number(r.arr) || 0,
            status: (['Active', 'Pending', 'Approved'].includes(String(r.status)) ? String(r.status) : 'Pending') as OpsAccountRow['status'],
          }));
          allRows = [...allRows, ...added];
          syncData();
          return { accepted: added.length };
        },
      });
    }

    if (next === 'export' && !exportMounted) {
      exportMounted = true;
      exportWidget = new Export(workspaceEl.querySelector<HTMLElement>('#ref-ops-export-mount')!, {
        document: buildExportDoc(getFilteredRows()),
        defaultFormat: 'pdf',
      });
    } else if (next === 'export' && exportMounted) {
      exportWidget.update({ document: buildExportDoc(getFilteredRows()) });
    }

    if (next === 'overview') {
      requestAnimationFrame(() => chart.resize());
    }
  };

  new AppShell(host, {
    id: 'ref-ops-shell',
    brandTitle: 'Pallattu Ops',
    activeNavId: 'overview',
    navGroups: [
      {
        id: 'workspace',
        label: 'Workspace',
        items: [
          { id: 'overview', label: 'Overview' },
          { id: 'import', label: 'Import CSV' },
          { id: 'export', label: 'Export Report' },
        ],
      },
    ],
    mainHtml: '<div class="ref-ops-slot"></div>',
    onNavSelect: (item) => {
      if (item.id === 'overview' || item.id === 'import' || item.id === 'export') {
        switchView(item.id, false);
      }
    },
  });

  attachWorkspace();

  query = new Query(workspaceEl.querySelector<HTMLElement>('#ref-ops-query-mount')!, {
    schema: OPS_QUERY_SCHEMA,
    ast: emptyAst(),
    onChange: () => syncData(),
  });

  table = new Table(workspaceEl.querySelector<HTMLElement>('#ref-ops-table-mount')!, {
    rows: allRows,
    rowKey: 'id',
    searchable: true,
    selectable: 'multiple',
    columns: [
      { key: 'account', label: 'Account', width: 150, pinned: 'left' },
      { key: 'region', label: 'Region', width: 90 },
      { key: 'tier', label: 'Tier', width: 100 },
      { key: 'status', label: 'Status', width: 95 },
      { key: 'arr', label: 'ARR', width: 110, pinned: 'right', valueFormat: 'currency' },
    ],
    bulkActions: [
      {
        id: 'approve',
        label: 'Approve Selected',
        tone: 'primary',
        onAction: ({ selectedRowKeys }) => {
          const keySet = new Set(selectedRowKeys);
          allRows = allRows.map((row) => (keySet.has(row.id) ? { ...row, status: 'Approved' } : row));
          table.clearSelection();
          syncData();
        },
      },
    ],
  });

  const syncAdapter = createChartTableSyncAdapter({
    onFilterChange: (f) => {
      chartRegionFilter = f.selectedCategory ? String(f.selectedCategory) : null;
      syncData();
    },
  });

  chart = new Chart(workspaceEl.querySelector<HTMLElement>('#ref-ops-chart-mount')!, {
    type: 'stackedBar',
    xField: 'region',
    series: [
      { key: 'Enterprise', label: 'Enterprise' },
      { key: 'Growth', label: 'Growth' },
    ],
    valueFormat: 'currency',
    data: buildChartData(allRows),
    showLegend: true,
    onSelect: (ev) => {
      const next = chartRegionFilter === String(ev.value) ? null : String(ev.value);
      syncAdapter.handleChartSelect({ ...ev, value: next ?? ev.value });
      chartRegionFilter = next;
      syncData();
    },
  });

  new Command(workspaceEl.querySelector<HTMLElement>('#ref-ops-command-mount')!, {
    id: 'ref-ops-command',
    title: 'Operations Commands',
    triggerLabel: 'Commands (⌘K)',
    triggerVariant: 'primary',
    globalShortcut: false,
    items: [
      { id: 'overview', label: 'Switch to Overview', group: 'Navigate' },
      { id: 'import', label: 'Open CSV Import', group: 'Navigate' },
      { id: 'export', label: 'Open Export Report', group: 'Navigate' },
      { id: 'filter-ent', label: 'Filter Enterprise Accounts', group: 'Actions' },
      { id: 'reset', label: 'Reset All Filters', group: 'Actions' },
    ],
    onSelect: ({ item }) => {
      if (item.id === 'overview' || item.id === 'import' || item.id === 'export') {
        switchView(item.id);
      } else if (item.id === 'filter-ent') {
        switchView('overview');
        query.setAst({
          schemaVersion: QUERY_SCHEMA_VERSION,
          root: {
            id: 'ops-root',
            kind: 'group',
            combinator: 'and',
            children: [{ id: 'ent-rule', kind: 'rule', field: 'tier', operator: 'eq', value: 'Enterprise' }],
          },
        });
        syncData();
      } else if (item.id === 'reset') {
        chartRegionFilter = null;
        query.setAst(emptyAst());
        syncData();
      }
    },
  });

  workspaceEl.querySelector<HTMLButtonElement>('#ref-ops-load-sample-csv')?.addEventListener('click', () => {
    const parsed = parseDelimitedText(SAMPLE_IMPORT_CSV);
    const existingIds = new Set(allRows.map((r) => r.id));
    const additions: OpsAccountRow[] = parsed.rows
      .filter((r) => !existingIds.has(String(r.id ?? '')))
      .map((r) => ({
        id: String(r.id ?? `ACC-${Date.now()}`),
        account: String(r.account ?? 'Imported Account'),
        region: (['North', 'South', 'East', 'West'].includes(String(r.region)) ? String(r.region) : 'North') as OpsAccountRow['region'],
        tier: (String(r.tier) === 'Growth' ? 'Growth' : 'Enterprise') as OpsAccountRow['tier'],
        arr: Number(r.arr) || 0,
        status: (['Active', 'Pending', 'Approved'].includes(String(r.status)) ? String(r.status) : 'Pending') as OpsAccountRow['status'],
      }));
    if (additions.length > 0) {
      allRows = [...allRows, ...additions];
      syncData();
      switchView('overview');
    }
  });

  // Preserve activeView reference to satisfy strict unused locals
  void activeView;
}
