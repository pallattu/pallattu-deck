import {
  Table,
  mountTableAnalysisControls,
  matchesColumnFilter,
  type TableColumn,
  type TableState,
} from '@pallattu/table';
import type {
  Chart,
  ChartType,
  RangeChartAdapter,
  RangeChartBindingMode,
} from '@pallattu/charts';
import { salesRows } from './sales-demo-data.js';

export interface StandaloneTableOptions {
  showToast?: (message: string) => void;
  mountedCharts?: Chart[];
}

let tableWorkspacePromise: Promise<void> | null = null;
function loadTableWorkspaceDemos(): Promise<void> {
  if (!tableWorkspacePromise) {
    tableWorkspacePromise = import('./table-workspace-demos.js').then((m) =>
      m.mountTableWorkspaceDemos()
    );
  }
  return tableWorkspacePromise;
}

let tableInitialized = false;
export function initStandaloneTable(options?: StandaloneTableOptions): void {
  const showToast = options?.showToast ?? (() => undefined);
  const mountedDemoCharts = options?.mountedCharts;
  if (tableInitialized) return;
  tableInitialized = true;

  const regions = ['North', 'South', 'East', 'West'];
  const categories = ['Platform', 'Analytics', 'Services'];
  const reps = ['A. Patel', 'M. Chen', 'R. Alvarez', 'J. Kim'];
  const bigRows = Array.from({ length: 50_000 }, (_, idx) => ({
    id: `ORD-${10000 + idx}`,
    region: regions[idx % regions.length]!,
    category: categories[idx % categories.length]!,
    rep: reps[idx % reps.length]!,
    units: (idx % 25) + 1,
    revenue: ((idx % 40) + 5) * 1250,
  }));

  const columns: TableColumn[] = [
    { key: 'id', label: 'Order ID', group: 'Order Info', width: 120, pinned: 'left', editable: false },
    {
      key: 'region',
      label: 'Region',
      group: 'Order Info',
      width: 110,
      editor: 'select',
      editorOptions: regions,
    },
    {
      key: 'category',
      label: 'Category',
      group: 'Order Info',
      width: 120,
      editor: 'select',
      editorOptions: categories,
    },
    { key: 'rep', label: 'Rep', group: 'Order Info', width: 120, editor: 'text' },
    {
      key: 'units',
      label: 'Units',
      group: 'Metrics',
      width: 90,
      align: 'right',
      valueFormat: 'number',
      editor: 'number',
      aggFunc: 'sum',
    },
    {
      key: 'revenue',
      label: 'Revenue',
      group: 'Metrics',
      width: 145,
      pinned: 'right',
      align: 'right',
      valueFormat: 'currency',
      editor: 'number',
      dataBar: true,
      aggFunc: 'sum',
    },
  ];

  const groupChk = document.getElementById('chk-group-region') as HTMLInputElement;
  const multiChk = document.getElementById('chk-multi-group') as HTMLInputElement;
  const totalsChk = document.getElementById('chk-pinned-totals') as HTMLInputElement;
  const pageChk = document.getElementById('chk-pagination') as HTMLInputElement;
  const editChk = document.getElementById('chk-editable') as HTMLInputElement;

  const makeTableOpts = () => ({
    rows: bigRows,
    rowKey: 'id',
    columns,
    searchable: true,
    columnFilters: true,
    selectable: true,
    editable: editChk.checked,
    pinnedTotals: totalsChk.checked,
    pagination: pageChk.checked ? { pageSize: 50, pageSizeOptions: [25, 50, 100] } : false,
    groupBy: multiChk.checked
      ? (['region', 'category'] as string[])
      : groupChk.checked
        ? 'region'
        : undefined,
    exportFilename: 'pallattu-50k-orders.csv',
  });

  const table = new Table(document.getElementById('standalone-table')!, makeTableOpts());

  const refreshTableOpts = () => {
    table.update({ ...makeTableOpts(), rows: table.getRows() });
  };
  groupChk.addEventListener('change', () => {
    if (groupChk.checked) multiChk.checked = false;
    refreshTableOpts();
  });
  multiChk.addEventListener('change', () => {
    if (multiChk.checked) groupChk.checked = false;
    refreshTableOpts();
  });
  totalsChk.addEventListener('change', refreshTableOpts);
  pageChk.addEventListener('change', refreshTableOpts);
  editChk.addEventListener('change', refreshTableOpts);

  document.getElementById('btn-table-undo')?.addEventListener('click', () => {
    void table.undoEdit();
  });
  document.getElementById('btn-table-redo')?.addEventListener('click', () => {
    void table.redoEdit();
  });
  document.getElementById('btn-table-print')?.addEventListener('click', () => {
    const html = table.buildPrintHtml('Pallattu Orders Print Preview', 'filtered');
    const win = window.open('', '_blank', 'width=900,height=640');
    if (win) {
      win.document.write(html);
      win.document.close();
    }
  });

  // Tree Data + Master/Detail showcase
  const treeHost = document.getElementById('standalone-tree-table');
  if (treeHost) {
    new Table(treeHost, {
      rows: [
        { id: 'org', parent: null, name: 'Global Revenue', owner: 'VP Sales', arr: 1420000 },
        { id: 'na', parent: 'org', name: 'North America', owner: 'A. Patel', arr: 840000 },
        { id: 'na-ent', parent: 'na', name: 'Enterprise', owner: 'J. Kim', arr: 560000 },
        { id: 'na-mid', parent: 'na', name: 'Mid-Market', owner: 'R. Alvarez', arr: 280000 },
        { id: 'emea', parent: 'org', name: 'EMEA', owner: 'M. Chen', arr: 580000 },
        { id: 'emea-uk', parent: 'emea', name: 'UK & Ireland', owner: 'L. Brooks', arr: 340000 },
      ],
      rowKey: 'id',
      searchable: false,
      exportable: false,
      treeData: { idField: 'id', parentField: 'parent' },
      columns: [
        { key: 'name', label: 'Segment', width: 200 },
        { key: 'owner', label: 'Owner', width: 120 },
        { key: 'arr', label: 'ARR', width: 120, align: 'right', valueFormat: 'currency' },
      ],
      detailRenderer: (row) => {
        const el = document.createElement('div');
        el.style.fontSize = '12px';
        el.textContent = `Segment "${String(row.name)}" owned by ${String(row.owner)} (ARR $${Number(row.arr).toLocaleString()})`;
        return el;
      },
    });
  }

  // 120-Column Horizontal Virtualization showcase
  const wideHost = document.getElementById('standalone-wide-table');
  if (wideHost) {
    const wideCols: TableColumn[] = [
      { key: 'id', label: 'Account', width: 100, pinned: 'left' },
      ...Array.from({ length: 118 }, (_, i) => ({
        key: `m${i + 1}`,
        label: `Metric ${i + 1}`,
        width: 96,
        align: 'right' as const,
      })),
      { key: 'score', label: 'Score', width: 90, pinned: 'right', align: 'right' },
    ];
    const wideRows = Array.from({ length: 400 }, (_, r) => {
      const row: Record<string, unknown> = { id: `ACCT-${100 + r}`, score: 60 + (r % 40) };
      for (let c = 1; c <= 118; c++) {
        row[`m${c}`] = ((r * 7 + c * 13) % 900) + 100;
      }
      return row;
    });
    new Table(wideHost, {
      rows: wideRows,
      rowKey: 'id',
      columns: wideCols,
      virtualizeColumns: true,
      searchable: false,
      exportable: false,
    });
  }

  // Multi-Level Grouping & Pinned Totals showcase
  const groupedHost = document.getElementById('standalone-grouped-table');
  if (groupedHost) {
    const groupedRows = salesRows.map((r, idx) => ({
      id: `grp-${idx}`,
      region: r.region,
      category: r.category,
      revenue: r.revenue,
      margin: Number(((0.22 + ((idx * 7) % 35) / 100)).toFixed(2)),
    }));
    new Table(groupedHost, {
      rows: groupedRows,
      rowKey: 'id',
      groupBy: ['region', 'category'],
      pinnedTotals: true,
      searchable: false,
      exportable: false,
      columns: [
        { key: 'region', label: 'Region', width: 100 },
        { key: 'category', label: 'Category', width: 110 },
        { key: 'revenue', label: 'Revenue', width: 120, align: 'right', valueFormat: 'currency', aggFunc: 'sum' },
        { key: 'margin', label: 'Avg Margin', width: 100, align: 'right', valueFormat: 'percent', aggFunc: 'avg' },
      ],
    });
  }

  // Live Streaming Updates & Density Switcher showcase
  const streamHost = document.getElementById('standalone-stream-table');
  if (streamHost) {
    const tickers = [
      { symbol: 'PLTU', sector: 'Analytics', price: 148.4, change: 0.024, volume: 184200 },
      { symbol: 'GRID', sector: 'Data', price: 89.15, change: -0.011, volume: 96400 },
      { symbol: 'SVGC', sector: 'Charts', price: 212.8, change: 0.038, volume: 241500 },
      { symbol: 'DECK', sector: 'Studio', price: 324.5, change: 0.016, volume: 152900 },
      { symbol: 'ZDEP', sector: 'Infra', price: 64.9, change: -0.005, volume: 78100 },
      { symbol: 'EDGE', sector: 'Cloud', price: 175.2, change: 0.019, volume: 133800 },
    ];
    let currentDensity: 'compact' | 'comfortable' | 'spacious' = 'comfortable';
    const streamCols: TableColumn[] = [
      { key: 'symbol', label: 'Symbol', width: 88 },
      { key: 'sector', label: 'Sector', width: 96 },
      { key: 'price', label: 'Price', width: 100, align: 'right', valueFormat: 'currency' },
      { key: 'change', label: 'Delta', width: 90, align: 'right', valueFormat: 'percent' },
      { key: 'volume', label: 'Volume', width: 100, align: 'right', valueFormat: 'number' },
    ];
    const streamTable = new Table(streamHost, {
      rows: tickers.map((t) => ({ ...t })),
      rowKey: 'symbol',
      density: currentDensity,
      searchable: false,
      exportable: false,
      columns: streamCols,
    });

    let streamTimer: ReturnType<typeof setInterval> | null = null;
    const streamBtn = document.getElementById('btn-stream-toggle');
    streamBtn?.addEventListener('click', () => {
      if (streamTimer) {
        clearInterval(streamTimer);
        streamTimer = null;
        streamBtn.textContent = 'Start Stream';
      } else {
        streamBtn.textContent = 'Stop Stream';
        streamTimer = setInterval(() => {
          const idx = Math.floor(Math.random() * tickers.length);
          const item = tickers[idx]!;
          const delta = (Math.random() - 0.48) * 0.02;
          item.price = Number(Math.max(10, item.price * (1 + delta)).toFixed(2));
          item.change = Number(delta.toFixed(3));
          item.volume += Math.floor(Math.random() * 2500);
          streamTable.applyTransaction({ update: [{ ...item }] });
        }, 300);
      }
    });

    const densitySelect = document.getElementById('select-stream-density') as HTMLSelectElement | null;
    densitySelect?.addEventListener('change', () => {
      currentDensity = densitySelect.value as 'compact' | 'comfortable' | 'spacious';
      streamTable.update({
        rows: tickers.map((t) => ({ ...t })),
        rowKey: 'symbol',
        density: currentDensity,
        searchable: false,
        exportable: false,
        columns: streamCols,
      });
    });
  }

  // Async Remote Row Model (100K Virtual Rows + Remote Grouping & Unloaded Totals) showcase
  const remoteHost = document.getElementById('standalone-remote-table');
  if (remoteHost) {
    let fetchCount = 0;
    const fetchBadge = document.getElementById('remote-fetch-badge');
    const reqPreview = document.getElementById('remote-request-preview');
    const errorChk = document.getElementById('chk-remote-error') as HTMLInputElement | null;
    const groupChk = document.getElementById('chk-remote-group') as HTMLInputElement | null;
    const regions = ['North', 'South', 'East', 'West'];
    // Deterministic 100,000-row simulated server catalog
    const remoteCatalog = Array.from({ length: 100_000 }, (_, i) => ({
      id: `REM-${String(i + 1).padStart(6, '0')}`,
      region: regions[i % 4]!,
      account: `Enterprise ${((i * 37) % 500) + 1}`,
      amount: 1250 + ((i * 197) % 48000),
    }));

    const remoteColumns: TableColumn[] = [
      { key: 'id', label: 'Row ID', width: 115 },
      { key: 'region', label: 'Region', width: 95, filterType: 'set' },
      { key: 'account', label: 'Account', width: 135, filterType: 'text' },
      { key: 'amount', label: 'Amount', width: 120, align: 'right', valueFormat: 'currency', filterType: 'number', aggFunc: 'sum' },
    ];

    const remoteSource = {
      blockSize: 100,
      maxCachedBlocks: 8,
      getDistinctValues: async ({ columnKey, searchQuery, columnFilters, filterSearch }: {
        columnKey: string;
        searchQuery: string;
        columnFilters: Record<string, any>;
        filterSearch?: string;
      }) => {
        await new Promise((r) => setTimeout(r, 40));
        if (errorChk?.checked) {
          throw new Error('Simulated backend timeout');
        }
        const q = searchQuery.trim().toLowerCase();
        const fq = (filterSearch ?? '').trim().toLowerCase();
        const filterEntries = Object.entries(columnFilters);
        const counts = new Map<string, number>();
        for (const row of remoteCatalog) {
          if (
            q &&
            !row.id.toLowerCase().includes(q) &&
            !row.region.toLowerCase().includes(q) &&
            !row.account.toLowerCase().includes(q)
          ) {
            continue;
          }
          let matches = true;
          for (const [colKey, spec] of filterEntries) {
            if (!matchesColumnFilter((row as Record<string, unknown>)[colKey], spec)) {
              matches = false;
              break;
            }
          }
          if (!matches) continue;
          const val = String((row as Record<string, unknown>)[columnKey] ?? '');
          if (fq && !val.toLowerCase().includes(fq)) continue;
          counts.set(val, (counts.get(val) ?? 0) + 1);
        }
        return Array.from(counts.entries())
          .sort((a, b) => a[0].localeCompare(b[0]))
          .slice(0, 100)
          .map(([value, count]) => ({ value, count }));
      },
      getRows: async ({ startRow, endRow, sorts, searchQuery, columnFilters, groupKeys, groupPath, measures }: {
        startRow: number;
        endRow: number;
        sorts: Array<{ key: string; direction: 'asc' | 'desc' }>;
        searchQuery: string;
        columnFilters: Record<string, any>;
        groupKeys?: string[];
        groupPath?: string[];
        measures?: Array<{ field: string; aggFunc: string }>;
      }) => {
        fetchCount += 1;
        if (fetchBadge) fetchBadge.textContent = `${fetchCount} fetches`;
        await new Promise((r) => setTimeout(r, 70));
        if (errorChk?.checked) {
          throw new Error('Simulated backend timeout');
        }
        const q = searchQuery.trim().toLowerCase();
        const filterEntries = Object.entries(columnFilters);
        let matched = remoteCatalog;
        if (q || filterEntries.length > 0) {
          matched = remoteCatalog.filter((row) => {
            if (
              q &&
              !row.id.toLowerCase().includes(q) &&
              !row.region.toLowerCase().includes(q) &&
              !row.account.toLowerCase().includes(q)
            ) {
              return false;
            }
            for (const [colKey, spec] of filterEntries) {
              if (!matchesColumnFilter((row as Record<string, unknown>)[colKey], spec)) {
                return false;
              }
            }
            return true;
          });
        }

        // Compute grand total across ALL matching (including unloaded) rows
        let grandAmount = 0;
        for (const r of matched) grandAmount += r.amount;

        // Remote group path child request (e.g. expanding "North")
        if (groupKeys && groupKeys.length > 0 && groupPath && groupPath.length > 0) {
          const regionTarget = groupPath[0]!;
          const children = matched.filter((r) => r.region === regionTarget);
          const slice = children.slice(startRow, endRow);
          if (reqPreview) {
            reqPreview.textContent = `Request #${fetchCount}: groupPath=${JSON.stringify(groupPath)} | measures=${JSON.stringify(measures ?? [])} -> ${slice.length} child rows loaded of ${children.length.toLocaleString()}`;
          }
          return { rows: slice, totalRows: children.length };
        }

        // Root remote grouping request
        if (groupKeys && groupKeys.length > 0) {
          const buckets = new Map<string, { count: number; amount: number }>();
          for (const r of matched) {
            const b = buckets.get(r.region) ?? { count: 0, amount: 0 };
            b.count += 1;
            b.amount += r.amount;
            buckets.set(r.region, b);
          }
          const groups = Array.from(buckets.entries()).map(([regionName, stats]) => ({
            groupKey: regionName,
            label: regionName,
            path: [regionName],
            childCount: stats.count,
            aggregates: { amount: stats.amount },
          }));
          if (reqPreview) {
            reqPreview.textContent = `Request #${fetchCount}: groupKeys=${JSON.stringify(groupKeys)} | measures=${JSON.stringify(measures ?? [])} -> ${groups.length} groups / ${matched.length.toLocaleString()} total rows (sum=$${grandAmount.toLocaleString()})`;
          }
          return {
            rows: [],
            totalRows: matched.length,
            groups,
            aggregates: { amount: grandAmount },
          };
        }

        let ordered = matched;
        if (sorts.length > 0) {
          ordered = [...matched].sort((a, b) => {
            for (const s of sorts) {
              const av = (a as Record<string, unknown>)[s.key];
              const bv = (b as Record<string, unknown>)[s.key];
              const cmp =
                typeof av === 'number' && typeof bv === 'number'
                  ? av - bv
                  : String(av ?? '').localeCompare(String(bv ?? ''));
              if (cmp !== 0) return s.direction === 'asc' ? cmp : -cmp;
            }
            return 0;
          });
        }
        const rows = ordered.slice(startRow, endRow);
        if (reqPreview) {
          reqPreview.textContent = `Request #${fetchCount}: range [${startRow}..${endRow}) | sorts=${JSON.stringify(sorts)} | search=${JSON.stringify(searchQuery)} | filters=${JSON.stringify(columnFilters)} -> ${rows.length} loaded / ${ordered.length.toLocaleString()} total matches`;
        }
        return { rows, totalRows: ordered.length, aggregates: { amount: grandAmount } };
      },
    };

    let activeRemoteTable: Table | null = null;
    const bulkActionBtn = document.getElementById('btn-remote-bulk-action');
    const mountRemoteTable = (grouped: boolean) => {
      activeRemoteTable?.destroy();
      remoteHost.innerHTML = '';
      activeRemoteTable = new Table(remoteHost, {
        rows: [],
        rowKey: 'id',
        selectable: true,
        columnFilters: true,
        pinnedTotals: true,
        groupBy: grouped ? ['region'] : undefined,
        exportable: false,
        columns: remoteColumns,
        remoteRowSource: remoteSource,
      });
    };

    bulkActionBtn?.addEventListener('click', () => {
      if (!activeRemoteTable) return;
      const desc = activeRemoteTable.getSelectionDescriptor();
      if (reqPreview) {
        reqPreview.textContent = `Bulk Action Descriptor: mode=${desc.mode} | selected=${desc.selectedCount.toLocaleString()} / ${desc.totalMatchingRows.toLocaleString()} | excluded=${JSON.stringify(desc.excludedRowKeys)} | query=${JSON.stringify(desc.query)}`;
      }
      showToast(
        `Prepared bulk action for ${desc.selectedCount.toLocaleString()} matching records (${desc.excludedRowKeys.length} excluded)`
      );
    });

    mountRemoteTable(false);
    groupChk?.addEventListener('change', () => {
      mountRemoteTable(Boolean(groupChk.checked));
    });
  }

  // Editing Lifecycle, Custom Cell Renderers, Validation & Saved View showcase
  const customHost = document.getElementById('standalone-custom-table');
  if (customHost) {
    const statusPalette: Record<string, [string, string]> = {
      Healthy: ['#dcfce7', '#166534'],
      'At Risk': ['#fef3c7', '#92400e'],
      Blocked: ['#fee2e2', '#991b1b'],
    };
    const priorities = ['Critical', 'High', 'Medium', 'Low'];
    const projectRows = [
      { id: 'p1', priority: 'Medium', project: 'Billing Migration', status: 'Healthy', budget: 185000, owner: 'A. Patel' },
      { id: 'p2', priority: 'High', project: 'Realtime Sync', status: 'At Risk', budget: 142000, owner: 'J. Kim' },
      { id: 'p3', priority: 'Critical', project: 'EU Data Residency', status: 'Healthy', budget: 230000, owner: 'R. Alvarez' },
      { id: 'p4', priority: 'Low', project: 'Legacy Sunset', status: 'Blocked', budget: 64000, owner: 'M. Chen' },
      { id: 'p5', priority: 'Medium', project: 'Mobile Analytics', status: 'Healthy', budget: 118000, owner: 'S. Nair' },
    ];
    const saveModeSelect = document.getElementById('select-edit-save-mode') as HTMLSelectElement | null;
    const statusEl = document.getElementById('custom-edit-status');
    const VIEW_STORAGE_KEY = 'pallattu-custom-table-view-v1';
    let savedViewSnapshot: TableState | null = null;

    const customTable = new Table(customHost, {
      rows: projectRows,
      rowActions: true,
      rowKey: 'id',
      editable: true,
      selectable: true,
      columnFilters: true,
      searchable: false,
      exportable: false,
      columns: [
        { key: 'project', label: 'Project', width: 155, filterType: 'text' },
        {
          key: 'status',
          label: 'Status',
          width: 105,
          filterType: 'text',
          editor: 'select',
          editorOptions: ['Healthy', 'At Risk', 'Blocked'],
          cellRenderer: ({ value }) => {
            const label = String(value ?? '');
            const [bg, fg] = statusPalette[label] ?? ['#f1f5f9', '#334155'];
            const pill = document.createElement('span');
            pill.textContent = label;
            pill.style.cssText = `display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;background:${bg};color:${fg};`;
            return pill;
          },
        },
        {
          key: 'budget',
          label: 'Budget',
          width: 120,
          align: 'right',
          editor: 'number',
          valueFormat: 'currency',
          validate: (next) => (Number(next) < 0 ? 'Budget must be >= 0' : null),
        },
        { key: 'owner', label: 'Owner', width: 105 },
        {
          key: 'priority', label: 'Priority', editor: 'select', editorOptions: priorities,
          comparator: (a, b) => priorities.indexOf(String(a)) - priorities.indexOf(String(b)),
        },
      ],
      async onBeforeEditCommit(changes) {
        const mode = saveModeSelect?.value ?? 'instant';
        if (statusEl) {
          statusEl.textContent = `Pending host commit for ${changes.length} cell(s) (${mode})...`;
        }
        if (mode === 'delayed') {
          await new Promise((r) => setTimeout(r, 400));
        } else if (mode === 'reject') {
          await new Promise((r) => setTimeout(r, 150));
          throw new Error('Host rejected save (simulated server conflict)');
        }
      },
      onCellEdit(changes) {
        const summary = changes
          .map((c) => `${c.rowKey}.${c.columnKey}: ${String(c.previousValue)} -> ${String(c.nextValue)}`)
          .join(', ');
        if (statusEl) statusEl.textContent = `Committed to host: ${summary}`;
      },
      onEditError(err) {
        if (statusEl) statusEl.textContent = `Rolled back: ${err.message}. Switch mode to Instant and click Retry.`;
      },
      getContextMenuItems: ({ row }) => [
        {
          id: 'notify',
          label: `Flag "${String(row.project)}" for review`,
          onSelect: () => showToast(`Flagged ${String(row.project)} (${String(row.owner)})`),
        },
      ],
    });

    const analysisHost = document.getElementById('custom-analysis-controls');
    if (analysisHost) {
      const key = 'pallattu-project-named-views-v1';
      mountTableAnalysisControls(analysisHost, customTable, {
        load: () => JSON.parse(localStorage.getItem(key) ?? '[]'),
        save: views => localStorage.setItem(key, JSON.stringify(views)),
      });
    }

    document.getElementById('btn-custom-undo')?.addEventListener('click', () => {
      const ok = customTable.undo();
      if (statusEl) statusEl.textContent = ok ? 'Undid last edit.' : 'Nothing to undo.';
    });
    document.getElementById('btn-custom-redo')?.addEventListener('click', () => {
      const ok = customTable.redo();
      if (statusEl) statusEl.textContent = ok ? 'Redid edit.' : 'Nothing to redo.';
    });
    document.getElementById('btn-custom-save-view')?.addEventListener('click', () => {
      savedViewSnapshot = customTable.getState();
      localStorage.setItem(VIEW_STORAGE_KEY, JSON.stringify(savedViewSnapshot));
      if (statusEl) {
        statusEl.textContent = `Saved view state (columns=${savedViewSnapshot.columnOrder.join(',')}, filters=${Object.keys(savedViewSnapshot.columnFilters).length}, selected=${savedViewSnapshot.selectedRowKeys.length}).`;
      }
      showToast('Saved table view state');
    });
    document.getElementById('btn-custom-restore-view')?.addEventListener('click', () => {
      const raw = localStorage.getItem(VIEW_STORAGE_KEY);
      const state = savedViewSnapshot ?? (raw ? (JSON.parse(raw) as TableState) : null);
      if (state) {
        customTable.setState(state);
        if (statusEl) statusEl.textContent = 'Restored saved column order, filters, and selection.';
        showToast('Restored table view state');
      } else if (statusEl) {
        statusEl.textContent = 'No saved view yet. Click Save View first.';
      }
    });
  }

  // Derived Columns & Richer Aggregates showcase
  const derivedHost = document.getElementById('standalone-derived-table');
  if (derivedHost) {
    const derivedRows = [
      { id: 'd1', account: 'Northwind', closeDate: '2026-01-15', revenue: 100000, cost: 80000 }, // 20.0%
      { id: 'd2', account: 'Northwind', closeDate: '2026-02-10', revenue: 10000, cost: 2000 }, // 80.0%
      { id: 'd3', account: 'Contoso', closeDate: '2026-02-22', revenue: 0, cost: 0 }, // null margin
      { id: 'd4', account: null, closeDate: '2026-03-08', revenue: 50000, cost: 25000 }, // 50.0%, null account
    ];
    const marginGetter = (row: Record<string, unknown>) => {
      const rev = Number(row.revenue);
      const cost = Number(row.cost);
      return Number.isFinite(rev) && rev > 0 ? (rev - cost) / rev : null;
    };
    const weightedMarginAgg = (groupRows: Record<string, unknown>[]) => {
      let totalRev = 0;
      let totalProfit = 0;
      for (const r of groupRows) {
        const rev = Number(r.revenue);
        const cost = Number(r.cost);
        if (Number.isFinite(rev) && Number.isFinite(cost)) {
          totalRev += rev;
          totalProfit += rev - cost;
        }
      }
      return totalRev > 0 ? totalProfit / totalRev : null;
    };
    const derivedTable = new Table(derivedHost, {
      rows: derivedRows,
      rowKey: 'id',
      columnFilters: true,
      pinnedTotals: true,
      searchable: false,
      exportable: false,
      editableCalculatedColumns: true,
      columns: [
        { key: 'account', label: 'Account (Distinct)', width: 145, aggFunc: 'countDistinct' },
        { key: 'closeDate', label: 'Close Date', width: 105, filterType: 'date' },
        { key: 'revenue', label: 'Revenue', group: 'Financials', width: 115, align: 'right', valueFormat: 'currency', aggFunc: 'sum' },
        { key: 'cost', label: 'Cost', group: 'Financials', width: 105, align: 'right', valueFormat: 'currency', aggFunc: 'sum' },
        {
          key: 'marginAvg',
          label: 'Margin (Row Avg)',
          group: 'Financials',
          width: 135,
          align: 'right',
          filterType: 'number',
          valueGetter: marginGetter,
          valueFormat: { type: 'percent', decimals: 1 },
          aggFunc: 'avg',
        },
        {
          key: 'marginWeighted',
          label: 'Margin (Weighted)',
          group: 'Financials',
          width: 145,
          align: 'right',
          filterType: 'number',
          valueGetter: marginGetter,
          valueFormat: { type: 'percent', decimals: 1 },
          aggFunc: weightedMarginAgg,
        },
        { key: 'profit', label: 'Profit', valueFormat: 'currency', hidden: true, valueGetter: row => Number(row.revenue) - Number(row.cost) },
      ],
    });
    const analysisHost = document.getElementById('derived-analysis-controls');
    if (analysisHost) {
      const key = 'pallattu-derived-named-views-v1';
      mountTableAnalysisControls(analysisHost, derivedTable, {
        load: () => JSON.parse(localStorage.getItem(key) ?? '[]'),
        save: views => localStorage.setItem(key, JSON.stringify(views)),
      });
    }
    document.getElementById('btn-derived-export-xlsx')?.addEventListener('click', () => {
      const bytes = derivedTable.downloadXlsx('pallattu-derived-margin.xlsx', {
        sheetName: 'Derived Margin',
        includeTotals: true,
        escapeFormulas: true,
      });
      showToast(`Exported typed XLSX workbook (${bytes.byteLength.toLocaleString()} bytes)`);
    });
    document.getElementById('btn-derived-export-csv')?.addEventListener('click', () => {
      const csv = derivedTable.exportCsv({ scope: 'filtered', escapeFormulas: true });
      showToast(`Exported derived margin CSV (${csv.split('\r\n').length - 1} rows)`);
    });
  }

  // Interactive Revenue Pivot showcase
  const pivotHost = document.getElementById('standalone-pivot-table');
  if (pivotHost) {
    const pivotRows = [
      { id: 'pv1', region: 'North', quarter: 'Q1', category: 'Hardware', revenue: 12000, profit: 3600 },
      { id: 'pv2', region: 'North', quarter: 'Q1', category: 'Services', revenue: 8000, profit: 4000 },
      { id: 'pv3', region: 'North', quarter: 'Q2', category: 'Hardware', revenue: 15000, profit: 4500 },
      { id: 'pv4', region: 'South', quarter: 'Q1', category: 'Hardware', revenue: 10000, profit: 2000 },
      { id: 'pv5', region: 'South', quarter: 'Q2', category: 'Services', revenue: 20000, profit: 10000 },
    ];
    const pivotTable = new Table(pivotHost, {
      rows: pivotRows,
      rowKey: 'id',
      pivotable: true,
      editableCalculatedColumns: true,
      pinnedTotals: true,
      columnFilters: true,
      searchable: true,
      exportable: true,
      calculatedColumns: [
        {
          key: 'margin',
          label: 'Margin',
          formula: 'profit / revenue',
          valueFormat: { type: 'percent', decimals: 1 },
          width: 110,
          align: 'right',
        },
      ],
      columns: [
        { key: 'id', label: 'ID', width: 80 },
        { key: 'region', label: 'Region', width: 120 },
        { key: 'quarter', label: 'Quarter', width: 100 },
        { key: 'category', label: 'Category', width: 120 },
        { key: 'revenue', label: 'Revenue', width: 120, align: 'right', valueFormat: 'currency', aggFunc: 'sum' },
        { key: 'profit', label: 'Profit', width: 120, align: 'right', valueFormat: 'currency', aggFunc: 'sum' },
      ],
    });
    const pivotAnalysisHost = document.getElementById('pivot-analysis-controls');
    if (pivotAnalysisHost) {
      const storageKey = 'pallattu-pivot-named-views-v1';
      mountTableAnalysisControls(pivotAnalysisHost, pivotTable, {
        load: () => JSON.parse(localStorage.getItem(storageKey) ?? '[]'),
        save: views => localStorage.setItem(storageKey, JSON.stringify(views)),
      });
    }
  }

  void loadTableWorkspaceDemos();

  // Automatic Row Height, Wrapped Text, Detail Panel & Cell Spanning showcase
  const spanningHost = document.getElementById('standalone-spanning-table');
  if (spanningHost) {
    const depts = ['Platform', 'Analytics', 'Security', 'Infrastructure'];
    const spanningRows = Array.from({ length: 24 }, (_, idx) => {
      const isBanner = idx % 6 === 0;
      const dept = depts[Math.floor(idx / 6) % depts.length]!;
      return {
        id: `sp-${idx + 1}`,
        department: dept,
        isBanner,
        rowSpanCount: idx % 6 === 1 ? 2 : 1,
        owner: isBanner ? '' : ['A. Patel', 'J. Kim', 'R. Alvarez', 'M. Chen'][idx % 4]!,
        description: isBanner
          ? `${dept} Q4 Milestone Summary (spans across Owner and Description columns)`
          : idx % 3 === 1
            ? `Long wrapped operational description for ${dept} item #${idx + 1}: validates multi-line row virtualization, prefix-sum scroll offsets, and zero overlap with expanded detail panels.`
            : `Standard ${dept} task #${idx + 1} with normal single-line height.`,
        status: isBanner ? 'Milestone' : idx % 2 === 0 ? 'On Track' : 'In Review',
      };
    });

    const spanningTable = new Table(spanningHost, {
      rows: spanningRows,
      rowKey: 'id',
      autoRowHeight: true,
      detailRowHeight: 92,
      searchable: false,
      exportable: false,
      columns: [
        {
          key: 'department',
          label: 'Department',
          width: 115,
          pinned: 'left',
          rowSpan: (row) => Number(row.rowSpanCount ?? 1),
        },
        {
          key: 'description',
          label: 'Description (Wrapped)',
          width: 240,
          wrapText: true,
          colSpan: (row) => (row.isBanner ? 2 : 1),
        },
        { key: 'owner', label: 'Owner', width: 100 },
        { key: 'status', label: 'Status', width: 100 },
      ],
      detailRenderer: (row) => {
        const panel = document.createElement('div');
        panel.style.cssText =
          'padding:10px 16px;font-size:12px;line-height:1.5;background:var(--pd-surface-subtle);width:100%;';
        panel.textContent = `Expanded Detail Panel for ${String(row.id)} (${String(row.department)}): ${String(row.description)}`;
        return panel;
      },
    });

    document.getElementById('btn-spanning-toggle-detail')?.addEventListener('click', () => {
      spanningTable.toggleRowDetail('sp-2');
    });
  }

  // Create Chart from Selected Range (Linked vs Snapshot) showcase
  const rangeTableHost = document.getElementById('standalone-range-chart-table');
  const rangeChartHost = document.getElementById('standalone-range-chart');
  if (rangeTableHost && rangeChartHost) {
    const rangeRows = [
      { id: 'q1', quarter: 'Q1', revenue: 180000, expenses: 110000 },
      { id: 'q2', quarter: 'Q2', revenue: 235000, expenses: 132000 },
      { id: 'q3', quarter: 'Q3', revenue: 278000, expenses: 148000 },
      { id: 'q4', quarter: 'Q4', revenue: 342000, expenses: 175000 },
    ];
    const typeSelect = document.getElementById('select-range-chart-type') as HTMLSelectElement | null;
    const modeSelect = document.getElementById('select-range-chart-mode') as HTMLSelectElement | null;
    const statusEl = document.getElementById('range-chart-status');
    let rangeChart: Chart | null = null;
    let rangeAdapter: RangeChartAdapter | null = null;

    const rangeTable = new Table(rangeTableHost, {
      rows: rangeRows,
      rowKey: 'id',
      editable: true,
      columnFilters: true,
      searchable: false,
      exportable: false,
      columns: [
        { key: 'quarter', label: 'Quarter', width: 90, filterType: 'text' },
        { key: 'revenue', label: 'Revenue', width: 115, align: 'right', editor: 'number', valueFormat: 'currency' },
        { key: 'expenses', label: 'Expenses', width: 115, align: 'right', editor: 'number', valueFormat: 'currency' },
      ],
      onCellEdit() {
        const updated = rangeAdapter?.refresh();
        if (updated && statusEl) {
          statusEl.textContent = `Linked chart updated after cell edit (${updated.data.length} rows).`;
        }
      },
      onFilterChange() {
        const updated = rangeAdapter?.refresh();
        if (updated && statusEl) {
          statusEl.textContent = `Linked chart updated after grid filter (${updated.data.length} rows).`;
        }
      },
    });

    const createOrUpdateRangeChart = () => {
      let rangeData = rangeTable.getSelectedRangeData();
      if (rangeData.rows.length === 0 || rangeData.numericFields.length === 0) {
        rangeTable.setCellRange(
          { rowKey: 'q1', columnKey: 'quarter' },
          { rowKey: 'q4', columnKey: 'expenses' }
        );
        rangeData = rangeTable.getSelectedRangeData();
      }
      const boundKeys = {
        rowKeys: [...rangeData.rowKeys],
        columnKeys: [...rangeData.columnKeys],
      };
      const chartType = (typeSelect?.value ?? 'bar') as ChartType;
      const mode = (modeSelect?.value ?? 'linked') as RangeChartBindingMode;
      void import('@pallattu/charts').then(({ Chart, createRangeChartAdapter }) => {
        rangeAdapter = createRangeChartAdapter({
          chartType,
          mode,
          getRangeData: () => rangeTable.getSelectedRangeData(boundKeys),
          overrides: { valueFormat: 'currency' },
          onOptions: (opts) => {
            if (!rangeChart) {
              rangeChart = new Chart(rangeChartHost, opts);
              mountedDemoCharts?.push(rangeChart);
            } else {
              rangeChart.update(opts);
            }
          },
        });
        const snap = rangeAdapter.getSnapshot();
        if (statusEl) {
          statusEl.textContent = `Created ${chartType} chart in ${mode} mode (${snap.rows.length} rows, series: ${snap.numericFields.join(', ')}).`;
        }
      });
    };

    document.getElementById('btn-range-select-demo')?.addEventListener('click', () => {
      rangeTable.setCellRange(
        { rowKey: 'q1', columnKey: 'quarter' },
        { rowKey: 'q4', columnKey: 'expenses' }
      );
      if (statusEl) statusEl.textContent = 'Selected Q1-Q4 (Quarter, Revenue, Expenses). Click Create Chart.';
    });

    document.getElementById('btn-range-create-chart')?.addEventListener('click', createOrUpdateRangeChart);

    typeSelect?.addEventListener('change', () => {
      rangeAdapter?.setChartType((typeSelect.value ?? 'bar') as ChartType);
    });
    modeSelect?.addEventListener('change', () => {
      const nextMode = (modeSelect.value ?? 'linked') as RangeChartBindingMode;
      rangeAdapter?.setMode(nextMode);
      if (statusEl) {
        statusEl.textContent =
          nextMode === 'linked'
            ? 'Switched to linked mode: grid edits and filters update the chart.'
            : 'Switched to snapshot mode: chart is frozen at current range.';
      }
    });
  }
}

