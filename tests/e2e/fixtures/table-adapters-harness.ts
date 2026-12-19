import 'zone.js';
import '@angular/compiler';
import { ElementRef, NgZone, SimpleChange } from '@angular/core';
import { createElement, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createApp, defineComponent, h, ref as vueRef } from 'vue';
import type { Table as TableInstance, TableCellChange, TableColumn, TableOptions, TableRow } from '@pallattu/table';
import { PallattuTableView as ReactTable } from '@pallattu/react/table';
import { PallattuTableView as VueTable } from '@pallattu/vue/table';
import { PallattuTableComponent as AngularTableComponent } from '@pallattu/angular/table';
import { pallattuTable as svelteTableAction } from '@pallattu/svelte';

export interface AdapterFixtureResult {
  adapter: string;
  rejectedAmountPreserved: boolean;
  rejectedErrorShown: boolean;
  acceptedPersistedToHost: boolean;
  undoPreservedOnPresentationUpdate: boolean;
  undoClearedOnControlledRefresh: boolean;
  refreshedValueRendered: boolean;
  domCleanedOnUnmount: boolean;
  remountedFromHost: boolean;
}

const COLUMNS: TableColumn[] = [
  { key: 'id', label: 'Order', width: 100 },
  { key: 'account', label: 'Account', width: 160, editable: true },
  { key: 'amount', label: 'Amount', width: 120, editor: 'number', editable: true },
];

function createHostStore() {
  let rows: TableRow[] = [
    { id: 'ORD-1', account: 'Northstar', amount: 1200 },
    { id: 'ORD-2', account: 'Harbor', amount: 850 },
  ];
  return {
    getRows: () => rows,
    onBeforeEditCommit: async (changes: TableCellChange[]) => {
      if (changes.some((c) => c.columnKey === 'amount' && Number(c.nextValue) < 0)) {
        return false;
      }
      return true;
    },
    onCellEdit: (changes: TableCellChange[]) => {
      const updates = new Map(changes.map((c) => [`${c.rowKey}:${c.columnKey}`, c.nextValue]));
      rows = rows.map((row) =>
        updates.has(`${row.id}:amount`) ? { ...row, amount: updates.get(`${row.id}:amount`) } : row
      );
    },
    refreshFromHost: () => {
      rows = rows.map((row) => (row.id === 'ORD-1' ? { ...row, amount: 1800 } : { ...row }));
      return rows;
    },
  };
}

async function exerciseSharedFlow(
  adapter: string,
  hostEl: HTMLElement,
  getInstance: () => TableInstance | null,
  triggerPresentationUpdate: () => Promise<void>,
  triggerControlledRefresh: (nextRows: TableRow[]) => Promise<void>,
  unmount: () => Promise<void>,
  remount: (persistedRows: TableRow[]) => Promise<void>,
  store: ReturnType<typeof createHostStore>
): Promise<AdapterFixtureResult> {
  const inst = getInstance();
  if (!inst) throw new Error(`${adapter}: instance not mounted`);

  // 1. Host rejection on negative value rolls back
  const rejectedOk = await inst.commitCellChanges([
    {
      rowKey: 'ORD-1',
      columnKey: 'amount',
      previousValue: 1200,
      nextValue: -50,
      row: inst.getRows()[0]!,
    },
  ]);
  const rejectedAmountPreserved = !rejectedOk && inst.getRows()[0]?.amount === 1200;
  const rejectedErrorShown = Boolean(hostEl.querySelector('.pt-table-edit-banner')?.textContent?.trim());

  // 2. Valid edit persists to host store and pushes edit history
  const acceptedOk = await inst.commitCellChanges([
    {
      rowKey: 'ORD-1',
      columnKey: 'amount',
      previousValue: 1200,
      nextValue: 1450,
      row: inst.getRows()[0]!,
    },
  ]);
  const acceptedPersistedToHost = acceptedOk && store.getRows()[0]?.amount === 1450 && inst.canUndoEdit;

  // 3. Same-ref presentation update preserves undo history
  await triggerPresentationUpdate();
  const undoPreservedOnPresentationUpdate = Boolean(getInstance()?.canUndoEdit);

  // 4. Controlled refresh (new rows ref) replaces data and resets edit history
  const nextRows = store.refreshFromHost();
  await triggerControlledRefresh(nextRows);
  const refreshedInst = getInstance()!;
  const undoClearedOnControlledRefresh = !refreshedInst.canUndoEdit;
  const refreshedValueRendered = (hostEl.textContent ?? '').includes('1800');

  // 5. Unmount cleans DOM
  await unmount();
  const domCleanedOnUnmount = hostEl.querySelectorAll('.pt-table-root').length === 0;

  // 6. Remount from host store restores persisted rows
  await remount(store.getRows());
  const remountedFromHost = Boolean(getInstance()?.getRows()[0]?.amount === 1800);
  await unmount();

  return {
    adapter,
    rejectedAmountPreserved,
    rejectedErrorShown,
    acceptedPersistedToHost,
    undoPreservedOnPresentationUpdate,
    undoClearedOnControlledRefresh,
    refreshedValueRendered,
    domCleanedOnUnmount,
    remountedFromHost,
  };
}

const nextTick = () => new Promise<void>((r) => setTimeout(r, 30));

async function runReactAdapter(): Promise<AdapterFixtureResult> {
  const hostEl = document.getElementById('react-table-host')!;
  const store = createHostStore();
  let tableRef: TableInstance | null = null;
  let setDensity!: (d: 'comfortable' | 'compact') => void;
  let setRows!: (r: TableRow[]) => void;

  function ReactHost({ initialRows }: { initialRows: TableRow[] }) {
    const [rows, updateRows] = useState(initialRows);
    const [density, updateDensity] = useState<'comfortable' | 'compact'>('comfortable');
    setRows = updateRows;
    setDensity = updateDensity;
    return createElement(ReactTable, {
      ref: (inst: TableInstance | null) => {
        tableRef = inst;
      },
      rows,
      rowKey: 'id',
      editable: true,
      density,
      columns: COLUMNS,
      onBeforeEditCommit: store.onBeforeEditCommit,
      onCellEdit: store.onCellEdit,
    });
  }

  let root = createRoot(hostEl);
  root.render(createElement(ReactHost, { initialRows: store.getRows() }));
  await nextTick();

  return exerciseSharedFlow(
    'react',
    hostEl,
    () => tableRef,
    async () => {
      setDensity('compact');
      await nextTick();
    },
    async (nextRows) => {
      setRows(nextRows);
      await nextTick();
    },
    async () => {
      root.unmount();
      await nextTick();
    },
    async (persistedRows) => {
      root = createRoot(hostEl);
      root.render(createElement(ReactHost, { initialRows: persistedRows }));
      await nextTick();
    },
    store
  );
}

async function runVueAdapter(): Promise<AdapterFixtureResult> {
  const hostEl = document.getElementById('vue-table-host')!;
  const store = createHostStore();
  let exposed: { getInstance: () => TableInstance | null } | null = null;
  let setDensity!: (d: 'comfortable' | 'compact') => void;
  let setRows!: (r: TableRow[]) => void;

  const mountVue = (initialRows: TableRow[]) => {
    const App = defineComponent({
      setup() {
        const rows = vueRef<TableRow[]>(initialRows);
        const density = vueRef<'comfortable' | 'compact'>('comfortable');
        setRows = (r) => {
          rows.value = r;
        };
        setDensity = (d) => {
          density.value = d;
        };
        return () =>
          h(VueTable, {
            ref: (c: unknown) => {
              exposed = c as { getInstance: () => TableInstance | null } | null;
            },
            options: {
              rows: rows.value,
              rowKey: 'id',
              editable: true,
              density: density.value,
              columns: COLUMNS,
              onBeforeEditCommit: store.onBeforeEditCommit,
              onCellEdit: store.onCellEdit,
            },
          });
      },
    });
    const app = createApp(App);
    app.mount(hostEl);
    return app;
  };

  let app = mountVue(store.getRows());
  await nextTick();

  return exerciseSharedFlow(
    'vue',
    hostEl,
    () => exposed?.getInstance() ?? null,
    async () => {
      setDensity('compact');
      await nextTick();
    },
    async (nextRows) => {
      setRows(nextRows);
      await nextTick();
    },
    async () => {
      app.unmount();
      await nextTick();
    },
    async (persistedRows) => {
      app = mountVue(persistedRows);
      await nextTick();
    },
    store
  );
}

async function runAngularAdapter(): Promise<AdapterFixtureResult> {
  const hostEl = document.getElementById('angular-table-host')! as HTMLDivElement;
  const store = createHostStore();
  const zone = new NgZone({ enableLongStackTrace: false });
  let comp: AngularTableComponent | null = null;
  let currentOpts: TableOptions = {
    rows: store.getRows(),
    rowKey: 'id',
    editable: true,
    density: 'comfortable',
    columns: COLUMNS,
    onBeforeEditCommit: store.onBeforeEditCommit,
    onCellEdit: store.onCellEdit,
  };

  const mountAngular = (opts: TableOptions) => {
    const c = new AngularTableComponent(zone);
    c.hostRef = new ElementRef(hostEl);
    c.options = opts;
    c.ngAfterViewInit();
    return c;
  };

  comp = mountAngular(currentOpts);
  await nextTick();

  return exerciseSharedFlow(
    'angular',
    hostEl,
    () => comp?.getInstance() ?? null,
    async () => {
      const prev = currentOpts;
      currentOpts = { ...currentOpts, density: 'compact' };
      comp!.options = currentOpts;
      comp!.ngOnChanges();
      void SimpleChange;
      void prev;
      await nextTick();
    },
    async (nextRows) => {
      currentOpts = { ...currentOpts, rows: nextRows };
      comp!.options = currentOpts;
      comp!.ngOnChanges();
      await nextTick();
    },
    async () => {
      comp?.ngOnDestroy();
      comp = null;
      await nextTick();
    },
    async (persistedRows) => {
      currentOpts = { ...currentOpts, rows: persistedRows };
      comp = mountAngular(currentOpts);
      await nextTick();
    },
    store
  );
}

async function runSvelteAdapter(): Promise<AdapterFixtureResult> {
  const hostEl = document.getElementById('svelte-table-host')!;
  const store = createHostStore();
  let inst: TableInstance | null = null;
  let baseOpts: TableOptions = {
    rows: store.getRows(),
    rowKey: 'id',
    editable: true,
    density: 'comfortable',
    columns: COLUMNS,
    onBeforeEditCommit: store.onBeforeEditCommit,
    onCellEdit: store.onCellEdit,
  };
  let handle = svelteTableAction(hostEl, {
    ...baseOpts,
    onInstance: (t) => {
      inst = t;
    },
  });
  await nextTick();

  return exerciseSharedFlow(
    'svelte',
    hostEl,
    () => inst,
    async () => {
      baseOpts = { ...baseOpts, density: 'compact' };
      handle.update?.({ ...baseOpts, onInstance: (t) => { inst = t; } });
      await nextTick();
    },
    async (nextRows) => {
      baseOpts = { ...baseOpts, rows: nextRows };
      handle.update?.({ ...baseOpts, onInstance: (t) => { inst = t; } });
      await nextTick();
    },
    async () => {
      handle.destroy?.();
      await nextTick();
    },
    async (persistedRows) => {
      baseOpts = { ...baseOpts, rows: persistedRows };
      handle = svelteTableAction(hostEl, {
        ...baseOpts,
        onInstance: (t) => {
          inst = t;
        },
      });
      await nextTick();
    },
    store
  );
}

declare global {
  interface Window {
    __runTableAdaptersOwnershipFixture?: () => Promise<AdapterFixtureResult[]>;
  }
}

window.__runTableAdaptersOwnershipFixture = async () => {
  return [
    await runReactAdapter(),
    await runVueAdapter(),
    await runAngularAdapter(),
    await runSvelteAdapter(),
  ];
};
