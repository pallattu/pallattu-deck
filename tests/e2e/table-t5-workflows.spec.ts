import { expect, test } from '@playwright/test';

const PACKED_TABLE_URL = 'http://127.0.0.1:4179/table-only.html';
const ADAPTERS_HARNESS_URL = 'http://127.0.0.1:4173/tests/e2e/fixtures/table-adapters-harness.html';

test.describe('Pallattu Table T5 workflows', () => {
  test('T5.1: runs shared edit, refresh, and rejection fixture through packed standalone table and <pallattu-table>', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(PACKED_TABLE_URL);
    await page.waitForSelector('.pt-table-root');

    const result = await page.evaluate(async () => {
      const mod = await import('/table-only/node_modules/@pallattu/table/dist/index.es.js');
      const { Table, registerTableElement } = mod;
      registerTableElement();

      const columns = [
        { key: 'id', label: 'Order', width: 100 },
        { key: 'account', label: 'Account', width: 150, editable: true },
        { key: 'amount', label: 'Amount', width: 110, editor: 'number', editable: true },
      ];

      // A. Packed standalone Table
      let hostRows = [
        { id: 'ORD-1', account: 'Northstar', amount: 1200 },
        { id: 'ORD-2', account: 'Harbor', amount: 850 },
      ];
      let baseOpts = {
        rows: hostRows,
        rowKey: 'id',
        editable: true,
        columns,
        onBeforeEditCommit: async (changes: Array<{ columnKey: string; nextValue: unknown }>) =>
          !changes.some((c) => c.columnKey === 'amount' && Number(c.nextValue) < 0),
        onCellEdit: (changes: Array<{ rowKey: string; columnKey: string; nextValue: unknown }>) => {
          const map = new Map(changes.map((c) => [`${c.rowKey}:${c.columnKey}`, c.nextValue]));
          hostRows = hostRows.map((r) =>
            map.has(`${r.id}:amount`) ? { ...r, amount: Number(map.get(`${r.id}:amount`)) } : r
          );
        },
      };

      const standaloneHost = document.createElement('div');
      standaloneHost.style.height = '220px';
      document.body.appendChild(standaloneHost);

      const tbl = new Table(standaloneHost, baseOpts);
      const standaloneRejected = !(await tbl.commitCellChanges([
        { rowKey: 'ORD-1', columnKey: 'amount', previousValue: 1200, nextValue: -50, row: hostRows[0]! },
      ]));
      const standaloneRollback = tbl.getRows()[0]?.amount === 1200;

      const standaloneAccepted = await tbl.commitCellChanges([
        { rowKey: 'ORD-1', columnKey: 'amount', previousValue: 1200, nextValue: 1450, row: hostRows[0]! },
      ]);
      // Presentation update keeping same external rows ref preserves edits and edit history
      tbl.update({ ...baseOpts, density: 'compact' });
      const standaloneUndoKeptOnSameRef = tbl.canUndoEdit && tbl.getRows()[0]?.amount === 1450;

      // Controlled refresh with new rows ref resets edit history
      hostRows = hostRows.map((r) => (r.id === 'ORD-1' ? { ...r, amount: 1800 } : { ...r }));
      tbl.update({ ...baseOpts, rows: hostRows });
      const standaloneUndoClearedOnNewRef = !tbl.canUndoEdit && tbl.getRows()[0]?.amount === 1800;
      tbl.destroy();
      const remounted = new Table(standaloneHost, { ...baseOpts, rows: hostRows });
      const standaloneRemountFromHost = remounted.getRows()[0]?.amount === 1800;
      remounted.destroy();
      standaloneHost.remove();

      // B. Packed <pallattu-table> Web Component
      let wcHostRows = [
        { id: 'ORD-1', account: 'Northstar', amount: 1200 },
        { id: 'ORD-2', account: 'Harbor', amount: 850 },
      ];
      const wc = document.createElement('pallattu-table') as any;
      wc.style.height = '220px';
      wc.options = {
        rows: wcHostRows,
        rowKey: 'id',
        editable: true,
        searchable: true,
        columns,
        onBeforeEditCommit: async (changes: Array<{ columnKey: string; nextValue: unknown }>) =>
          !changes.some((c) => c.columnKey === 'amount' && Number(c.nextValue) < 0),
        onCellEdit: (changes: Array<{ rowKey: string; columnKey: string; nextValue: unknown }>) => {
          const map = new Map(changes.map((c) => [`${c.rowKey}:${c.columnKey}`, c.nextValue]));
          wcHostRows = wcHostRows.map((r) =>
            map.has(`${r.id}:amount`) ? { ...r, amount: Number(map.get(`${r.id}:amount`)) } : r
          );
        },
      };
      document.body.appendChild(wc);

      const wcRejected = !(await wc.table.commitCellChanges([
        { rowKey: 'ORD-1', columnKey: 'amount', previousValue: 1200, nextValue: -50, row: wcHostRows[0]! },
      ]));
      const wcAccepted = await wc.table.commitCellChanges([
        { rowKey: 'ORD-1', columnKey: 'amount', previousValue: 1200, nextValue: 1450, row: wcHostRows[0]! },
      ]);
      wc.table.setSearchQuery('Northstar');

      // Disconnect & reconnect preserves committed edits and view state
      wc.remove();
      document.body.appendChild(wc);
      const wcPreservedAcrossReconnect =
        wc.table.getRows()[0]?.amount === 1450 && wc.table.getState().searchQuery === 'northstar';

      // Controlled refresh + remount
      wcHostRows = wcHostRows.map((r) => (r.id === 'ORD-1' ? { ...r, amount: 1800 } : { ...r }));
      wc.rows = wcHostRows;
      const wcRefreshed = wc.table.getRows()[0]?.amount === 1800;
      wc.remove();

      return {
        standaloneRejected,
        standaloneRollback,
        standaloneAccepted,
        standaloneUndoKeptOnSameRef,
        standaloneUndoClearedOnNewRef,
        standaloneRemountFromHost,
        wcRejected,
        wcAccepted,
        wcPreservedAcrossReconnect,
        wcRefreshed,
      };
    });

    expect(errors).toEqual([]);
    expect(result).toEqual({
      standaloneRejected: true,
      standaloneRollback: true,
      standaloneAccepted: true,
      standaloneUndoKeptOnSameRef: true,
      standaloneUndoClearedOnNewRef: true,
      standaloneRemountFromHost: true,
      wcRejected: true,
      wcAccepted: true,
      wcPreservedAcrossReconnect: true,
      wcRefreshed: true,
    });
  });

  test('T5.1: runs the same edit, refresh, and rejection fixture through React, Vue, Angular, and Svelte adapters', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);
    const results = await page.evaluate(() => window.__runTableAdaptersOwnershipFixture!());

    expect(errors).toEqual([]);
    expect(results).toHaveLength(4);
    for (const r of results) {
      expect(r).toEqual({
        adapter: r.adapter,
        rejectedAmountPreserved: true,
        rejectedErrorShown: true,
        acceptedPersistedToHost: true,
        undoPreservedOnPresentationUpdate: true,
        undoClearedOnControlledRefresh: true,
        refreshedValueRendered: true,
        domCleanedOnUnmount: true,
        remountedFromHost: true,
      });
    }
  });

  test('T5.2: surfaces row-add, row-delete, and clipboard failures distinctly while preserving focus and localized recovery', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(PACKED_TABLE_URL);
    await page.waitForSelector('.pt-table-root');

    const setup = await page.evaluate(async () => {
      const mod = await import('/table-only/node_modules/@pallattu/table/dist/index.es.js');
      const { Table } = mod;

      const host = document.createElement('div');
      host.id = 't5-2-host';
      host.style.height = '260px';
      host.style.width = '720px';
      document.body.appendChild(host);

      const state = {
        addMode: 'cancel' as 'cancel' | 'network' | 'ok',
        deleteMode: 'cancel' as 'cancel' | 'reject' | 'ok',
        clipboardDenied: true,
        copiedText: '',
        opErrors: [] as Array<{ operation: string; reason: string; retryable: boolean }>,
      };

      // Mock navigator.clipboard to simulate permission denied -> retry grant
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            if (state.clipboardDenied) {
              const err = new Error('Permission denied by browser policy.');
              err.name = 'NotAllowedError';
              throw err;
            }
            state.copiedText = text;
          },
        },
      });

      const table = new Table(host, {
        rows: [
          { id: 'R-1', name: 'Alpha', amount: 100 },
          { id: 'R-2', name: 'Beta', amount: 200 },
        ],
        rowKey: 'id',
        selectable: true,
        editable: true,
        allowRowAdd: true,
        allowRowDelete: true,
        columns: [
          { key: 'id', label: 'ID', width: 90 },
          { key: 'name', label: 'Name', width: 160, editable: true },
          { key: 'amount', label: 'Amount', width: 120, editor: 'number', editable: true },
        ],
        createEmptyRow: () => ({ id: 'R-3', name: 'Gamma', amount: 300 }),
        messages: {
          retry: 'Reintentar',
          rowAddCancelled: 'Alta cancelada',
          rowDeleteCancelled: 'Borrado cancelado',
          clipboardCopyFailed: (e: string) => `Error portapapeles: ${e}`,
        },
        onRowAdd: async () => {
          if (state.addMode === 'cancel') return false;
          if (state.addMode === 'network') throw new TypeError('Failed to fetch');
          return true;
        },
        onRowDelete: async () => {
          if (state.deleteMode === 'cancel') return false;
          if (state.deleteMode === 'reject') throw new Error('Foreign key constraint');
          return true;
        },
        onOperationError: (err: any) => {
          state.opErrors.push({ operation: err.operation, reason: err.reason, retryable: err.retryable });
        },
      });

      (window as any).__t52State = state;
      (window as any).__t52Table = table;
      return true;
    });
    expect(setup).toBe(true);

    const host = page.locator('#t5-2-host');
    const addBtn = host.locator('[data-pt-add-row="true"]');
    const banner = host.locator('.pt-table-edit-banner');
    const retryBtn = banner.locator('[data-pt-edit-retry="true"]');

    // 1. Cancelled add: no error banner, no onOperationError, focus stays on Add Row button, status updated
    await addBtn.focus();
    await addBtn.click();
    await expect(banner).toBeHidden();
    await expect(host.locator('[role="status"]').first()).toContainText('Alta cancelada');
    expect(await page.evaluate(() => (document.activeElement as HTMLElement)?.dataset.ptAddRow)).toBe('true');
    expect(await page.evaluate(() => (window as any).__t52State.opErrors.length)).toBe(0);

    // 2. Network failure on add: error banner with localized Reintentar, focus STILL on Add Row button
    await page.evaluate(() => { (window as any).__t52State.addMode = 'network'; });
    await addBtn.click();
    await expect(banner).toBeVisible();
    await expect(retryBtn).toHaveText('Reintentar');
    expect(await page.evaluate(() => (document.activeElement as HTMLElement)?.dataset.ptAddRow)).toBe('true');

    // Retry add now succeeds
    await page.evaluate(() => { (window as any).__t52State.addMode = 'ok'; });
    await retryBtn.click();
    await expect(banner).toBeHidden();
    expect(await page.evaluate(() => (window as any).__t52Table.getRows().length)).toBe(3);

    // 3. Delete cancellation vs rejection + focus preservation on Delete button
    await host.locator('[data-pt-row-key="R-3"] input[type="checkbox"]').click();
    const deleteBtn = host.locator('[data-pt-delete-rows="true"]');
    await deleteBtn.focus();
    await deleteBtn.click();
    await expect(banner).toBeHidden();
    await expect(host.locator('[role="status"]').first()).toContainText('Borrado cancelado');
    expect(await page.evaluate(() => (document.activeElement as HTMLElement)?.dataset.ptDeleteRows)).toBe('true');

    await page.evaluate(() => { (window as any).__t52State.deleteMode = 'reject'; });
    await deleteBtn.click();
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Foreign key constraint');
    expect(await page.evaluate(() => (document.activeElement as HTMLElement)?.dataset.ptDeleteRows)).toBe('true');

    await page.evaluate(() => { (window as any).__t52State.deleteMode = 'ok'; });
    await retryBtn.click();
    await expect(banner).toBeHidden();
    expect(await page.evaluate(() => (window as any).__t52Table.getRows().length)).toBe(2);

    // 4. Clipboard denied on Ctrl+C: localized recovery banner with Reintentar, focus stays on grid
    const scroller = host.locator('.pt-table-scroller');
    await host.locator('[data-pt-row-key="R-1"] [data-pt-col-key="name"]').click();
    await scroller.focus();
    await page.keyboard.press('ControlOrMeta+c');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Error portapapeles: Permission denied by browser policy.');
    expect(
      await page.evaluate(() => document.activeElement?.classList.contains('pt-table-scroller'))
    ).toBe(true);

    // Grant clipboard permission and click Retry: banner clears, clipboard written, focus restored to grid
    await page.evaluate(() => { (window as any).__t52State.clipboardDenied = false; });
    await retryBtn.click();
    await expect(banner).toBeHidden();
    expect(await page.evaluate(() => (window as any).__t52State.copiedText)).toBe('Alpha');
    expect(
      await page.evaluate(() => document.activeElement?.classList.contains('pt-table-scroller'))
    ).toBe(true);

    const opErrors = await page.evaluate(() => (window as any).__t52State.opErrors);
    expect(opErrors).toEqual([
      { operation: 'row-add', reason: 'network', retryable: true },
      { operation: 'row-delete', reason: 'rejected', retryable: true },
      { operation: 'clipboard-copy', reason: 'clipboard-denied', retryable: true },
    ]);
    expect(errors).toEqual([]);
  });

  test('T5.3: validates restored views, public patches, and state-sync envelopes consistently and preserves valid state on failure', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(PACKED_TABLE_URL);
    await page.waitForSelector('.pt-table-root');

    const result = await page.evaluate(async () => {
      const mod = await import('/table-only/node_modules/@pallattu/table/dist/index.es.js');
      const {
        Table,
        mountTableAnalysisControls,
        createMemoryTableSyncHub,
        createTableStateSync,
      } = mod;

      const host = document.createElement('div');
      host.style.height = '240px';
      const controlsHost = document.createElement('div');
      document.body.append(controlsHost, host);

      const opErrors: Array<{ operation: string; reason: string; message: string }> = [];
      const table = new Table(host, {
        rows: [
          { id: '1', region: 'North', revenue: 1200 },
          { id: '2', region: 'South', revenue: 800 },
          { id: '3', region: 'North', revenue: 400 },
        ],
        rowKey: 'id',
        columns: [
          { key: 'id', label: 'ID', width: 90 },
          { key: 'region', label: 'Region', width: 140 },
          { key: 'revenue', label: 'Revenue', width: 120 },
        ],
        onOperationError: (err: any) => {
          opErrors.push({ operation: err.operation, reason: err.reason, message: err.message });
        },
      });

      // Establish valid working view
      table.setGroupBy('region');
      table.setSorts([{ key: 'revenue', direction: 'desc' }]);
      table.setSearchQuery('North');

      // 1. Invalid partial patches via setState() must preserve current valid view
      table.setState({ columnWidths: { revenue: -50 } });
      table.setState({ filterExpression: { field: 'missingCol', operator: 'equals', value: 'X' } } as any);
      table.setState({ sorts: [{ key: 'missingCol', direction: 'asc' }] });
      const preservedAfterBadPatches =
        table.getState().searchQuery === 'north' &&
        table.getState().groupBy === 'region' &&
        table.getState().sorts[0]?.key === 'revenue';

      // 2. Old v0 / corrupted named view preserves current view
      const badV0Check = table.restoreState({ version: 2, searchQuery: 'bad' });
      const afterBadRestoreStillValid =
        !badV0Check.valid &&
        table.getState().searchQuery === 'north' &&
        table.getState().groupBy === 'region';

      // 3. Old minimal v1 named view (missing groupBy/filterExpression/pivot/expandedGroups) restores & resets grouping cleanly
      const legacyV1View = {
        version: 1,
        sorts: [{ key: 'revenue', direction: 'asc' }],
        searchQuery: 'south',
        columnFilters: {},
        columnOrder: ['id', 'region', 'revenue'],
        columnWidths: { revenue: 180 },
        hiddenColumns: [],
        pinnedColumns: { id: 'left' },
        selectedRowKeys: ['2'],
        focusedRowKey: null,
        collapsedGroups: [],
      };
      const brokenFieldView = {
        ...legacyV1View,
        filterExpression: {
          join: 'and',
          conditions: [{ field: 'removedField', operator: 'gt', value: 10 }],
        },
      };

      const views = [
        { name: 'LegacyV1', state: legacyV1View },
        { name: 'BrokenField', state: brokenFieldView },
      ];
      const cleanup = mountTableAnalysisControls(controlsHost, table, {
        load: () => views,
        save: () => {},
      });

      const viewSelect = controlsHost.querySelector('select') as HTMLSelectElement;
      const openBtn = Array.from(controlsHost.querySelectorAll('button')).find(
        (b) => b.textContent === 'Open view'
      ) as HTMLButtonElement;

      viewSelect.value = 'BrokenField';
      openBtn.click();
      const noticeAfterBroken = controlsHost.textContent ?? '';
      const preservedAfterBrokenView =
        table.getState().searchQuery === 'north' && table.getState().groupBy === 'region';

      viewSelect.value = 'LegacyV1';
      openBtn.click();
      const afterLegacyState = table.getState();
      const restoredLegacyV1 =
        afterLegacyState.searchQuery === 'south' &&
        afterLegacyState.sorts[0]?.direction === 'asc' &&
        afterLegacyState.columnWidths.revenue === 180 &&
        afterLegacyState.groupBy === undefined;

      // 4. Sync ignores invalid envelope and applies valid one
      const hub = createMemoryTableSyncHub();
      const sync = createTableStateSync(table, { transport: hub, originId: 'local' });
      hub.publish({
        kind: 'pallattu-table-state',
        version: 1,
        originId: 'remote',
        seq: 1,
        timestamp: Date.now() + 10,
        state: { columnWidths: { revenue: 0 } },
      });
      const preservedAfterBadSync = table.getState().columnWidths.revenue === 180;

      hub.publish({
        kind: 'pallattu-table-state',
        version: 1,
        originId: 'remote',
        seq: 1,
        timestamp: Date.now() + 20,
        state: { searchQuery: 'north' },
      });
      const appliedGoodSync = table.getState().searchQuery === 'north';

      sync.destroy();
      hub.destroy?.();
      cleanup();
      table.destroy();
      host.remove();
      controlsHost.remove();

      return {
        preservedAfterBadPatches,
        afterBadRestoreStillValid,
        hasMissingFieldNotice: noticeAfterBroken.includes('removedField'),
        preservedAfterBrokenView,
        restoredLegacyV1,
        preservedAfterBadSync,
        appliedGoodSync,
        opErrorCount: opErrors.length,
      };
    });

    expect(errors).toEqual([]);
    expect(result).toEqual({
      preservedAfterBadPatches: true,
      afterBadRestoreStillValid: true,
      hasMissingFieldNotice: true,
      preservedAfterBrokenView: true,
      restoredLegacyV1: true,
      preservedAfterBadSync: true,
      appliedGoodSync: true,
      opErrorCount: 5,
    });
  });

  test('T5.4: preserves remote blocks, expanded groups, and scroll position across presentation changes and aborts slow superseded queries', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(PACKED_TABLE_URL);
    await page.waitForSelector('.pt-table-root');

    const result = await page.evaluate(async () => {
      const mod = await import('/table-only/node_modules/@pallattu/table/dist/index.es.js');
      const { Table } = mod;

      const host = document.createElement('div');
      host.style.height = '240px';
      host.style.width = '680px';
      document.body.appendChild(host);

      const requests: Array<{
        groupPath: string[];
        sorts: Array<{ key: string; direction: string }>;
        signal?: AbortSignal;
      }> = [];
      let pendingSlowSort: {
        resolve: (val: any) => void;
        signal?: AbortSignal;
      } | null = null;
      let slowMode = false;

      const allNorth = Array.from({ length: 40 }, (_, i) => ({
        id: `N-${i + 1}`,
        region: 'North',
        revenue: (i + 1) * 100,
      }));

      const columns = [
        { key: 'id', label: 'ID', width: 90 },
        { key: 'region', label: 'Region', width: 140 },
        { key: 'revenue', label: 'Revenue', width: 130, aggFunc: 'sum' as const },
      ];

      const baseOpts = {
        rows: [],
        rowKey: 'id',
        groupBy: ['region'],
        columns,
        density: 'comfortable' as const,
        remoteRowSource: {
          blockSize: 20,
          maxCachedBlocks: 8,
          getRows: (req: any) => {
            requests.push({
              groupPath: req.groupPath ?? [],
              sorts: req.sorts ?? [],
              signal: req.signal,
            });
            if (slowMode) {
              return new Promise((resolve) => {
                pendingSlowSort = { resolve, signal: req.signal };
              });
            }
            if ((req.groupPath ?? []).length === 0) {
              return Promise.resolve({
                totalRows: 40,
                rows: [],
                groups: [
                  {
                    groupKey: 'region::North',
                    label: 'North',
                    path: ['North'],
                    childCount: 40,
                    aggregates: { revenue: 82000 },
                  },
                ],
              });
            }
            const sorted =
              req.sorts?.[0]?.direction === 'desc' ? [...allNorth].reverse() : allNorth;
            return Promise.resolve({
              totalRows: sorted.length,
              rows: sorted.slice(req.startRow, req.endRow),
            });
          },
        },
      };

      const table = new Table(host, baseOpts);
      const waitTick = () => new Promise<void>((r) => setTimeout(r, 30));
      await waitTick();

      // Expand North group -> triggers child block fetch
      const groupRow = host.querySelector<HTMLElement>('[role="row"][aria-expanded]');
      groupRow?.click();
      await waitTick();

      // Scroll viewport down so scroll position is non-zero
      const scroller = host.querySelector<HTMLElement>('.pt-table-scroller')!;
      scroller.scrollTop = 120;
      await waitTick();

      const requestsBeforePresentation = requests.length;
      const statsBefore = table.getRemoteStats();
      const scrollBefore = scroller.scrollTop;

      // Presentation-only mutations: hide a column, toggle density, change theme, reorder columns, setColumns label update
      table.setColumnVisibility('id', false);
      table.update({ ...baseOpts, density: 'compact', theme: { accent: '#0f766e' } });
      table.setColumnOrder(['revenue', 'region', 'id']);
      table.setColumns([
        { key: 'id', label: 'Record ID', width: 90 },
        { key: 'region', label: 'Territory', width: 140 },
        { key: 'revenue', label: 'Total Revenue', width: 130, aggFunc: 'sum' },
      ]);
      await waitTick();

      const requestsAfterPresentation = requests.length;
      const statsAfter = table.getRemoteStats();
      const scrollAfter = scroller.scrollTop;
      const stillExpanded = host.querySelector('[role="row"][aria-expanded="true"]') !== null;
      const renderedChildRow = host.querySelectorAll('[data-pt-row-key^="N-"]').length > 0;

      // Slow source cancellation test: start slow sort, trigger newer sort, confirm first AbortSignal aborted
      slowMode = true;
      table.setSorts([{ key: 'revenue', direction: 'asc' }]);
      await waitTick();
      const firstSlow = pendingSlowSort!;

      // Presentation change mid-flight MUST NOT abort slow request
      table.setColumnVisibility('id', true);
      const abortedByPresentation = Boolean(firstSlow.signal?.aborted);

      // Superseding query change MUST abort slow request
      slowMode = false;
      table.setSorts([{ key: 'revenue', direction: 'desc' }]);
      await waitTick();
      const abortedByNewQuery = Boolean(firstSlow.signal?.aborted);

      // Resolving the aborted request does nothing
      firstSlow.resolve({ totalRows: 999, rows: [{ id: 'STALE', region: 'Stale', revenue: 1 }] });
      await waitTick();
      const finalTotalRows = table.getRemoteStats()?.totalRows;

      table.destroy();
      host.remove();

      return {
        requestsBeforePresentation,
        requestsAfterPresentation,
        cachedBlocksBefore: statsBefore?.cachedBlocks ?? 0,
        cachedBlocksAfter: statsAfter?.cachedBlocks ?? 0,
        scrollBefore,
        scrollAfter,
        stillExpanded,
        renderedChildRow,
        abortedByPresentation,
        abortedByNewQuery,
        finalTotalRows,
      };
    });

    expect(errors).toEqual([]);
    expect(result.requestsAfterPresentation).toBe(result.requestsBeforePresentation);
    expect(result.cachedBlocksBefore).toBe(1);
    expect(result.cachedBlocksAfter).toBe(result.cachedBlocksBefore);
    expect(result.scrollBefore).toBeGreaterThan(100);
    expect(Math.abs(result.scrollAfter - result.scrollBefore)).toBeLessThanOrEqual(2);
    expect(result.stillExpanded).toBe(true);
    expect(result.renderedChildRow).toBe(true);
    expect(result.abortedByPresentation).toBe(false);
    expect(result.abortedByNewQuery).toBe(true);
    expect(result.finalTotalRows).toBe(40);
  });

  test('T5.5: associates rich editor errors with controls, jumps across pages by keyboard, and announces saves once in light and dark themes', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);

    // 1. Rich editors (autocomplete + textarea) accessibility & error linkage in light and dark themes
    const richResult = await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');
      const results: Array<Record<string, unknown>> = [];

      for (const themeMode of ['light', 'dark'] as const) {
        document.documentElement.dataset.theme = themeMode;
        const themeTokens =
          themeMode === 'dark'
            ? {
                bg: '#0f172a',
                surface: '#1e293b',
                surfaceSubtle: '#334155',
                border: '#475569',
                text: '#f8fafc',
                textMuted: '#cbd5e1',
                accent: '#3b82f6',
              }
            : {
                bg: '#ffffff',
                surface: '#ffffff',
                surfaceSubtle: '#f8fafc',
                border: '#cbd5e1',
                text: '#0f172a',
                textMuted: '#475569',
                accent: '#2563eb',
              };
        for (const [k, v] of Object.entries(themeTokens)) {
          const cssProp = `--pd-${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
          document.documentElement.style.setProperty(cssProp, v);
        }

        const host = document.createElement('div');
        host.style.cssText = 'height:240px;margin:12px;position:relative;';
        document.body.appendChild(host);

        const table = new Table(host, {
          rows: [
            { id: 'R-1', status: 'Open', notes: 'Approved item' },
            { id: 'R-2', status: 'Blocked', notes: 'Review needed' },
          ],
          rowKey: 'id',
          editable: true,
          editMode: 'cell',
          theme: themeTokens,
          columns: [
            { key: 'id', label: 'ID', width: 80 },
            {
              key: 'status',
              label: 'Status',
              width: 140,
              editable: true,
              editor: 'autocomplete',
              editorOptions: ['Open', 'Closed', 'Pending'],
              validate: (val) =>
                ['Open', 'Closed', 'Pending'].includes(String(val))
                  ? null
                  : 'Choose Open, Closed, or Pending',
            },
            {
              key: 'notes',
              label: 'Notes',
              width: 180,
              editable: true,
              editor: 'textarea',
              validate: (val) => (String(val).trim().length >= 5 ? null : 'Notes must be at least 5 characters'),
            },
          ],
        });

        // Test autocomplete combobox ARIA & validation error badge
        table.startCellEdit('R-1', 'status');
        const combo = host.querySelector<HTMLInputElement>('input[role="combobox"]')!;
        const initialControls = combo.getAttribute('aria-controls');
        const initialExpanded = combo.getAttribute('aria-expanded');
        const initialActive = combo.getAttribute('aria-activedescendant');
        const hasControls = Boolean(initialControls && document.getElementById(initialControls));
        const hasActiveDescendant = Boolean(initialActive && document.getElementById(initialActive));
        combo.value = 'Unknown';
        combo.dispatchEvent(new Event('input', { bubbles: true }));
        combo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

        const comboInvalid = combo.getAttribute('aria-invalid');
        const comboDescId = combo.getAttribute('aria-describedby');
        const comboErrEl = comboDescId ? document.getElementById(comboDescId) : null;
        const comboErrRole = comboErrEl?.getAttribute('role');
        const comboErrText = comboErrEl?.textContent?.trim() ?? '';
        const comboErrColor = comboErrEl ? getComputedStyle(comboErrEl).color : '';
        table.cancelCellEdit();

        // Test textarea editor validation error & popup theme styling
        table.startCellEdit('R-1', 'notes');
        const textarea = document.querySelector<HTMLTextAreaElement>('[data-pt-editor-popup="textarea"] textarea')!;
        textarea.value = 'Hi';
        textarea.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true })
        );
        const taInvalid = textarea.getAttribute('aria-invalid');
        const taDescId = textarea.getAttribute('aria-describedby');
        const taErrEl = taDescId ? document.getElementById(taDescId) : null;
        const taErrText = taErrEl?.textContent?.trim() ?? '';
        table.cancelCellEdit();

        table.destroy();
        host.remove();
        results.push({
          themeMode,
          hasControls,
          initialExpanded,
          hasActiveDescendant,
          comboInvalid,
          comboErrRole,
          comboErrText,
          comboErrColor,
          taInvalid,
          taErrText,
        });
      }
      return results;
    });

    for (const r of richResult) {
      expect(r.hasControls).toBe(true);
      expect(r.initialExpanded).toBe('true');
      expect(r.hasActiveDescendant).toBe(true);
      expect(r.comboInvalid).toBe('true');
      expect(r.comboErrRole).toBe('alert');
      expect(r.comboErrText).toBe('"Unknown" is not an allowed option.');
      expect(r.taInvalid).toBe('true');
      expect(r.taErrText).toBe('Notes must be at least 5 characters');
    }
    expect(richResult[0]!.comboErrColor).not.toBe(richResult[1]!.comboErrColor);

    // 2. Cross-page keyboard recovery, single live announcement per save outcome, Retry Failed, and row-edit validation
    await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');
      document.documentElement.dataset.theme = 'light';
      const host = document.createElement('div');
      host.id = 't55-batch-host';
      host.style.cssText = 'height:260px;margin:12px;';
      document.body.appendChild(host);

      let saveAttempt = 0;
      const rows = [
        { id: 'R-1', notes: 'Page one first', budget: 100 },
        { id: 'R-2', notes: 'Page one second', budget: 200 },
        { id: 'R-3', notes: 'Page two first', budget: 300 },
        { id: 'R-4', notes: 'Page two second', budget: 400 },
      ];
      const table = new Table(host, {
        rows,
        rowKey: 'id',
        editable: true,
        editMode: 'batch',
        pagination: { pageSize: 2, currentPage: 0 },
        columns: [
          { key: 'id', label: 'ID', width: 70 },
          {
            key: 'budget',
            label: 'Budget',
            width: 110,
            editable: true,
            editor: 'number',
            validate: (v) => (Number(v) >= 0 ? null : 'Budget must be zero or more'),
          },
          {
            key: 'notes',
            label: 'Notes',
            width: 180,
            editable: true,
            editor: 'textarea',
            validate: (v) => (String(v).trim().length >= 3 ? null : 'At least 3 characters'),
          },
        ],
        onSaveDrafts: async (drafts) => {
          saveAttempt += 1;
          const rejectedRows: Record<string, string> = {};
          if (saveAttempt === 1) {
            for (const d of drafts) {
              if (d.rowKey === 'R-4') rejectedRows['R-4'] = 'Approval limit exceeded';
            }
          }
          return {
            acceptedRowKeys: drafts.map((d) => d.rowKey).filter((rk) => !rejectedRows[rk]),
            rejectedRows,
          };
        },
      });

      // Stage valid draft on R-1 (page 1) and invalid draft on R-4 (page 2)
      table.setPage(1);
      table.startCellEdit('R-4', 'budget');
      const editorOnPage2 = host.querySelector<HTMLInputElement>('[data-pt-row-key="R-4"] input')!;
      editorOnPage2.value = '-25';
      editorOnPage2.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

      // Return to page 1 so invalid cell is off-page
      table.setPage(0);
      table.startCellEdit('R-1', 'budget');
      const editorOnPage1 = host.querySelector<HTMLInputElement>('[data-pt-row-key="R-1"] input')!;
      editorOnPage1.value = '150';
      editorOnPage1.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

      const announcements: string[] = [];
      const announcer = host.querySelector<HTMLElement>('[data-pt-live-announcer="true"]')!;
      const observer = new MutationObserver(() => {
        const text = announcer.textContent?.trim();
        if (text) announcements.push(text);
      });
      observer.observe(announcer, { childList: true, characterData: true, subtree: true });

      (window as any).__t55 = { table, host, announcements, observer };
    });

    // Activate "Go to first error" button via keyboard (Enter) from page 1
    const goToErrorBtn = page.locator('#t55-batch-host [data-pt-draft-first-error="true"]');
    await expect(goToErrorBtn).toBeVisible();
    await goToErrorBtn.focus();
    await page.keyboard.press('Enter');

    // Should navigate to page 2 and focus R-4 budget editor with linked error message
    await expect(page.locator('#t55-batch-host [data-pt-row-key="R-4"]')).toBeVisible();
    const focusedAfterJump = await page.evaluate(() => {
      const active = document.activeElement as HTMLInputElement | null;
      const errId = active?.getAttribute('aria-describedby');
      return {
        tag: active?.tagName,
        invalid: active?.getAttribute('aria-invalid'),
        errText: errId ? document.getElementById(errId)?.textContent?.trim() : null,
      };
    });
    expect(focusedAfterJump).toEqual({
      tag: 'INPUT',
      invalid: 'true',
      errText: 'Budget must be zero or more',
    });

    // Correct the invalid cell value with keyboard
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('450');
    await page.keyboard.press('Enter');

    // Save batch -> R-1 succeeds, R-4 fails on attempt 1 -> strictly 1 live announcement
    await page.locator('#t55-batch-host [data-pt-draft-save="true"]').click();
    await expect(page.locator('#t55-batch-host [data-pt-draft-save="true"]')).toHaveText('Retry Failed');

    const afterPartial = await page.evaluate(() => {
      const s = (window as any).__t55;
      return {
        announcements: [...s.announcements],
        invalidCells: s.table.getInvalidDraftCells().map((d: any) => `${d.rowKey}:${d.saveError}`),
      };
    });
    expect(afterPartial.announcements).toHaveLength(1);
    expect(afterPartial.announcements[0]).toContain('Saved 1 row');
    expect(afterPartial.announcements[0]).toContain('1 failed');
    expect(afterPartial.invalidCells).toEqual(['R-4:Approval limit exceeded']);

    // Retry Failed -> succeeds, strictly 1 additional live announcement, drafts cleared
    await page.evaluate(() => {
      (window as any).__t55.announcements.length = 0;
    });
    await page.locator('#t55-batch-host [data-pt-draft-save="true"]').click();
    await expect(page.locator('#t55-batch-host [data-pt-draft-save="true"]')).toHaveCount(0);

    const afterRetry = await page.evaluate(() => {
      const s = (window as any).__t55;
      const a = [...s.announcements];
      s.observer.disconnect();
      s.table.destroy();
      s.host.remove();
      delete (window as any).__t55;
      return a;
    });
    expect(afterRetry).toHaveLength(1);
    expect(afterRetry[0]).toContain('Saved 1');

    // 3. Row-edit validation ARIA association and "Go to first error" button
    const rowEditResult = await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.style.cssText = 'height:220px;margin:12px;';
      document.body.appendChild(host);

      const table = new Table(host, {
        rows: [{ id: 'RE-1', amount: 50, notes: 'ok' }],
        rowKey: 'id',
        editable: true,
        editMode: 'row',
        columns: [
          { key: 'id', label: 'ID', width: 70 },
          {
            key: 'amount',
            label: 'Amount',
            width: 110,
            editable: true,
            editor: 'number',
            validate: (v) => (Number(v) >= 10 ? null : 'Minimum is 10'),
          },
          { key: 'notes', label: 'Notes', width: 120, editable: true },
        ],
      });

      table.startRowEdit('RE-1', 'notes');
      const amountInput = host.querySelector<HTMLInputElement>('[data-pt-row-edit-field="amount"]')!;
      amountInput.value = '2';
      amountInput.dispatchEvent(new Event('input', { bubbles: true }));
      await table.commitRowEdit();

      const firstErrBtn = host.querySelector<HTMLButtonElement>('[data-pt-row-edit-first-error="true"]');
      firstErrBtn?.click();

      const focusedEl = document.activeElement as HTMLElement | null;
      const focusedField = focusedEl?.getAttribute('data-pt-row-edit-field');
      const invalidAttr = focusedEl?.getAttribute('aria-invalid');
      const descId = focusedEl?.getAttribute('aria-describedby');
      const errBadge = descId ? document.getElementById(descId)?.textContent?.trim() : null;

      table.destroy();
      host.remove();
      return { focusedField, invalidAttr, errBadge };
    });

    expect(rowEditResult).toEqual({
      focusedField: 'amount',
      invalidAttr: 'true',
      errBadge: 'Minimum is 10',
    });

    expect(errors).toEqual([]);
  });

  test('T5.6: scrolls near the end of 50,000 rows with vertical rowSpan recovery and runs range operations cleanly', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);

    const metrics = await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.style.cssText = 'height:320px;width:720px;';
      document.body.appendChild(host);

      const ROW_COUNT = 50_000;
      const rows = Array.from({ length: ROW_COUNT }, (_, i) => ({
        id: `R-${i}`,
        group: `Grp-${Math.floor(i / 4)}`,
        a: i + 1,
        b: (i % 100) + 10,
        c: (i % 50) * 2,
      }));

      const table = new Table(host, {
        rows,
        rowKey: 'id',
        rowHeight: 32,
        overscan: 4,
        editable: true,
        editMode: 'batch',
        columns: [
          { key: 'id', label: 'ID', width: 90 },
          {
            key: 'group',
            label: 'Group',
            width: 120,
            rowSpan: (_r, idx) => (idx % 4 === 0 ? 4 : 1),
          },
          { key: 'a', label: 'A', width: 100, editable: true, editor: 'number' },
          { key: 'b', label: 'B', width: 100, editable: true, editor: 'number' },
          { key: 'c', label: 'C', width: 100, editable: true, editor: 'number' },
        ],
      });

      const scroller = host.querySelector<HTMLElement>('.pt-table-scroller')!;
      // Scroll so viewport starts inside the middle of a 4-row span at row 49,900..49,903
      const tScroll0 = performance.now();
      scroller.scrollTop = 49_902 * 32;
      scroller.dispatchEvent(new Event('scroll'));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const scrollRenderMs = performance.now() - tScroll0;

      const renderedRows = host.querySelectorAll('[data-pt-row-key]').length;
      const renderedCells = host.querySelectorAll('[role="gridcell"]').length;
      const visibleRowKeys = Array.from(host.querySelectorAll<HTMLElement>('[data-pt-row-key]')).map(
        (el) => el.dataset.ptRowKey
      );
      const continuedGroupCells = Array.from(
        host.querySelectorAll<HTMLElement>('[data-pt-col-key="group"]')
      ).map((el) => ({
        hidden: el.getAttribute('aria-hidden'),
        text: el.textContent?.trim(),
      }));

      // Large range selection near end (1,500 rows x 3 cols = 4,500 cells)
      const tRange0 = performance.now();
      table.setCellRange(
        { rowKey: 'R-48400', columnKey: 'a' },
        { rowKey: 'R-49899', columnKey: 'c' }
      );
      const summary = table.getSelectionSummary();
      const tsv = table.copySelectionToTsv(true);
      await table.fillDown();
      const rangeOpsMs = performance.now() - tRange0;

      const draftsCount = table.getDraftChanges().length;
      table.destroy();
      host.remove();

      return {
        scrollRenderMs,
        renderedRows,
        renderedCells,
        hasNearEndRow: visibleRowKeys.includes('R-49902'),
        continuedGroupCells: continuedGroupCells.slice(0, 6),
        summaryCount: summary.cellCount,
        tsvLines: tsv.split('\n').length,
        draftsCount,
        rangeOpsMs,
      };
    });

    expect(errors).toEqual([]);
    expect(metrics.hasNearEndRow).toBe(true);
    expect(metrics.renderedRows).toBeLessThan(40);
    expect(metrics.renderedCells).toBeLessThan(200);
    // First rendered row around ~49,898 restores Grp-12474/12475 span continuation without blanking visible span text
    expect(metrics.continuedGroupCells.some((c) => c.text && c.text.startsWith('Grp-1247'))).toBe(true);
    expect(metrics.summaryCount).toBe(4_500);
    expect(metrics.tsvLines).toBe(1_501);
    expect(metrics.draftsCount).toBeGreaterThan(4_000);
    expect(metrics.rangeOpsMs).toBeLessThan(2_000);
  });

  test('T5.7: handles 1,000,000 reported remote rows with a small block cache across deep jumps, block eviction, keyboard End/PageDown, and grouping', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);

    const result = await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');
      const waitTick = () => new Promise<void>((r) => setTimeout(r, 30));

      const TOTAL = 1_000_000;
      const fetchedRanges: Array<{ startRow: number; endRow: number; groupPath: string[] }> = [];

      const host = document.createElement('div');
      host.style.cssText = 'height:320px;width:680px;';
      document.body.appendChild(host);

      const table = new Table(host, {
        rows: [],
        rowKey: 'id',
        rowHeight: 34,
        overscan: 3,
        columns: [
          { key: 'id', label: 'ID', width: 120 },
          { key: 'region', label: 'Region', width: 120 },
          { key: 'seq', label: 'Sequence', width: 120 },
        ],
        remoteRowSource: {
          blockSize: 100,
          maxCachedBlocks: 5,
          getRows: async (req) => {
            fetchedRanges.push({
              startRow: req.startRow,
              endRow: req.endRow,
              groupPath: req.groupPath ?? [],
            });
            const end = Math.min(TOTAL, req.endRow);
            const rows = [];
            for (let i = req.startRow; i < end; i++) {
              rows.push({ id: `M-${i}`, region: 'Global', seq: i });
            }
            return { totalRows: TOTAL, rows };
          },
        },
      });

      await waitTick();
      const scroller = host.querySelector<HTMLElement>('.pt-table-scroller')!;
      const ariaRowCount = scroller.getAttribute('aria-rowcount');
      const initialRowZero = host.querySelector('[data-pt-row-key="M-0"]') !== null;

      // Deep scroll jump to ~95% (around row 950,000) without allocating 1M DOM or JS row placeholders
      const maxScroll = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
      scroller.scrollTop = Math.floor(maxScroll * 0.95);
      scroller.dispatchEvent(new Event('scroll'));
      await waitTick();

      const deepRowRendered = Array.from(host.querySelectorAll<HTMLElement>('[data-pt-row-key]')).some((el) => {
        const idx = Number(el.getAttribute('aria-rowindex')) || 0;
        return idx > 900_000;
      });
      const statsAfterDeepJump = table.getRemoteStats();

      // Trigger several more distinct jumps -> cache remains strictly bounded <= maxCachedBlocks (5)
      for (const frac of [0.25, 0.45, 0.65, 0.85]) {
        scroller.scrollTop = Math.floor(maxScroll * frac);
        scroller.dispatchEvent(new Event('scroll'));
        await waitTick();
      }
      const statsAfterEviction = table.getRemoteStats();

      // Keyboard navigation: focus grid and press End -> reaches row 999,999
      scroller.scrollTop = 0;
      scroller.dispatchEvent(new Event('scroll'));
      await waitTick();
      const firstRowCell = host.querySelector<HTMLElement>('[data-pt-row-key="M-0"] [role="gridcell"]');
      firstRowCell?.click();
      scroller.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      await waitTick();
      const lastRowLoaded = host.querySelector('[data-pt-row-key="M-999999"]') !== null;

      // Grouped mode with 1,000,000 children inside a single expanded group
      table.setGroupBy(['region']);
      table.update({
        rows: [],
        rowKey: 'id',
        rowHeight: 34,
        groupBy: ['region'],
        columns: [
          { key: 'id', label: 'ID', width: 120 },
          { key: 'region', label: 'Region', width: 120 },
          { key: 'seq', label: 'Sequence', width: 120 },
        ],
        remoteRowSource: {
          blockSize: 100,
          maxCachedBlocks: 5,
          getRows: async (req) => {
            if ((req.groupPath ?? []).length === 0) {
              return {
                totalRows: TOTAL,
                rows: [],
                groups: [
                  { groupKey: 'region::All', label: 'All', path: ['All'], childCount: TOTAL },
                ],
              };
            }
            const end = Math.min(TOTAL, req.endRow);
            const rows = [];
            for (let i = req.startRow; i < end; i++) {
              rows.push({ id: `MG-${i}`, region: 'All', seq: i });
            }
            return { totalRows: TOTAL, rows };
          },
        },
      });
      await waitTick();
      table.setGroupExpanded('region::All', true);
      await waitTick();
      const groupedMaxScroll = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
      scroller.scrollTop = Math.floor(groupedMaxScroll * 0.95);
      scroller.dispatchEvent(new Event('scroll'));
      await waitTick();
      const groupedDeepLoaded = Array.from(host.querySelectorAll<HTMLElement>('[data-pt-row-key]')).some((el) =>
        (el.dataset.ptRowKey ?? '').startsWith('MG-9')
      );

      table.destroy();
      host.remove();

      return {
        ariaRowCount,
        initialRowZero,
        deepRowRendered,
        cachedBlocksAfterJump: statsAfterDeepJump?.cachedBlocks ?? 0,
        cachedBlocksAfterEviction: statsAfterEviction?.cachedBlocks ?? 0,
        lastRowLoaded,
        groupedDeepLoaded,
        fetchedCount: fetchedRanges.length,
      };
    });

    expect(errors).toEqual([]);
    expect(result.ariaRowCount).toBe('1000001');
    expect(result.initialRowZero).toBe(true);
    expect(result.deepRowRendered).toBe(true);
    expect(result.cachedBlocksAfterJump).toBeLessThanOrEqual(5);
    expect(result.cachedBlocksAfterEviction).toBeLessThanOrEqual(5);
    expect(result.lastRowLoaded).toBe(true);
    expect(result.groupedDeepLoaded).toBe(true);
    expect(result.fetchedCount).toBeGreaterThan(2);
  });

  test('T5.8: exports workbooks with normalized case-insensitive unique sheet names and valid OOXML XML in browser', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);

    const out = await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');
      const { toMultiSheetXlsx } = await import('/packages/table/src/xlsx.ts');

      const decodeZipEntries = (bytes: Uint8Array): Record<string, string> => {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const decoder = new TextDecoder();
        let eocd = -1;
        for (let i = bytes.length - 22; i >= 0; i--) {
          if (view.getUint32(i, true) === 0x06054b50) {
            eocd = i;
            break;
          }
        }
        const total = view.getUint16(eocd + 10, true);
        let cd = view.getUint32(eocd + 16, true);
        const files: Record<string, string> = {};
        for (let i = 0; i < total; i++) {
          const size = view.getUint32(cd + 24, true);
          const nameLen = view.getUint16(cd + 28, true);
          const extraLen = view.getUint16(cd + 30, true);
          const commentLen = view.getUint16(cd + 32, true);
          const localOff = view.getUint32(cd + 42, true);
          const name = decoder.decode(bytes.subarray(cd + 46, cd + 46 + nameLen));
          const localNameLen = view.getUint16(localOff + 26, true);
          const localExtraLen = view.getUint16(localOff + 28, true);
          const start = localOff + 30 + localNameLen + localExtraLen;
          files[name] = decoder.decode(bytes.subarray(start, start + size));
          cd += 46 + nameLen + extraLen + commentLen;
        }
        return files;
      };

      const cols = [
        { key: 'id', label: 'ID' },
        { key: 'text', label: 'Text' },
      ];
      const rows = [
        { id: 1, text: 'Alpha & Beta' },
        { id: 2, text: '=SUM(A1:A2)' },
      ];
      const workbookBytes = toMultiSheetXlsx([
        { name: 'Report', columns: cols, rows },
        { name: 'report', columns: cols, rows },
        { name: "'EdgeName'", columns: cols, rows },
        { name: '', columns: cols, rows },
        { name: 'Extremely_Long_Worksheet_Tab_Name_Exceeding_Limit', columns: cols, rows },
      ]);
      const files = decodeZipEntries(workbookBytes);
      const doc = new DOMParser().parseFromString(files['xl/workbook.xml']!, 'application/xml');
      const parserErr = doc.querySelector('parsererror')?.textContent ?? null;
      const sheetNames = Array.from(doc.querySelectorAll('sheet')).map((el) => el.getAttribute('name') ?? '');

      const host = document.createElement('div');
      host.style.height = '180px';
      document.body.appendChild(host);
      const tbl = new Table(host, { rows, rowKey: 'id', columns: cols });
      const singleBytes = tbl.exportXlsx({ sheetName: "'Single Sheet'?" });
      const singleFiles = decodeZipEntries(singleBytes);
      const singleDoc = new DOMParser().parseFromString(singleFiles['xl/workbook.xml']!, 'application/xml');
      const singleSheetName = singleDoc.querySelector('sheet')?.getAttribute('name') ?? '';
      tbl.destroy();
      host.remove();

      return {
        parserErr,
        sheetNames,
        singleSheetName,
        hasRels: Boolean(files['xl/_rels/workbook.xml.rels']),
        hasContentTypes: Boolean(files['[Content_Types].xml']),
      };
    });

    expect(errors).toEqual([]);
    expect(out.parserErr).toBeNull();
    expect(out.hasRels).toBe(true);
    expect(out.hasContentTypes).toBe(true);
    expect(out.sheetNames).toEqual([
      'Report',
      'report (2)',
      'EdgeName',
      'Sheet4',
      'Extremely_Long_Worksheet_Tab_Na',
    ]);
    expect(new Set(out.sheetNames.map((n) => n.toLowerCase())).size).toBe(5);
    expect(out.singleSheetName).toBe('Single Sheet');
  });

  test('T5.9: aligns accepted, derived, date, multiline, and formula values across TSV, CSV, XLSX, and Print HTML with labeled controls', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);

    const out = await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');

      const host = document.createElement('div');
      host.style.cssText = 'height:280px;width:640px;';
      document.body.appendChild(host);

      const dt = new Date('2026-07-01T08:15:00.000Z');
      const table = new Table(host, {
        rows: [
          { id: '1', dt, amount: -42.5, text: 'Alpha\nBeta' },
          { id: '2', dt: '2026-07-02', amount: 1500, text: '=SUM(B1:B2)' },
        ],
        rowKey: 'id',
        locale: 'en-US',
        editable: true,
        editMode: 'batch',
        exportable: true,
        calculatedColumns: [
          { key: 'doubleAmt', label: 'Double', formula: 'amount * 2', valueFormat: 'number' },
        ],
        columns: [
          { key: 'id', label: 'ID', width: 70 },
          { key: 'dt', label: 'Date', width: 140 },
          { key: 'amount', label: 'Amount', width: 100, editable: true, valueFormat: { type: 'number', decimals: 2 } },
          { key: 'text', label: 'Notes', width: 140, editable: true },
        ],
      });

      // Stage an unaccepted batch draft on row 1 amount -> exports & TSV must use accepted value (-42.5)
      table.startCellEdit('1', 'amount');
      const input = host.querySelector<HTMLInputElement>('[data-pt-row-key="1"] input')!;
      input.value = '9999';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

      table.setCellRange(
        { rowKey: '1', columnKey: 'id' },
        { rowKey: '2', columnKey: 'doubleAmt' }
      );

      const exportBtn = host.querySelector<HTMLButtonElement>('[data-pt-export-csv="true"]')!;
      const exportBtnText = exportBtn.textContent?.trim() ?? '';
      const exportBtnTitle = exportBtn.getAttribute('title') ?? '';
      const exportBtnAriaDesc = exportBtn.getAttribute('aria-description') ?? '';

      const tsv = table.copySelectionToTsv(true);
      const csv = table.exportCsv();
      const xlsx = table.exportXlsx();
      const printHtml = table.buildPrintHtml('Fixture Print');

      table.destroy();
      host.remove();

      return {
        exportBtnText,
        exportBtnTitle,
        exportBtnAriaDesc,
        tsv,
        csv,
        xlsxHeaderOk: xlsx[0] === 0x50 && xlsx[1] === 0x4b,
        printHtml,
      };
    });

    expect(errors).toEqual([]);
    expect(out.exportBtnText).toBe('Export CSV');
    expect(out.exportBtnTitle).toContain('accepted formatted values');
    expect(out.exportBtnAriaDesc).toBe(out.exportBtnTitle);

    // Accepted value (-42.5) used rather than pending draft (9999)
    expect(out.tsv).not.toContain('9999');
    expect(out.csv).not.toContain('9999');
    expect(out.printHtml).not.toContain('9999');

    // Derived calculated column, ISO date, multiline, and formula escaping aligned
    expect(out.tsv).toContain('2026-07-01T08:15:00.000Z');
    expect(out.csv).toContain('2026-07-01T08:15:00.000Z');
    expect(out.printHtml).toContain('2026-07-01T08:15:00.000Z');
    expect(out.tsv).toContain('"Alpha\nBeta"');
    expect(out.csv).toContain('"Alpha\nBeta"');
    expect(out.printHtml).toContain('Alpha\nBeta');
    expect(out.csv).toContain("'=SUM(B1:B2)");
    expect(out.tsv).toContain('-42.5\t"Alpha');
    expect(out.tsv).toContain('-85');
    expect(out.csv).toContain('-42.5');
    expect(out.csv).toContain('-85');
    expect(out.xlsxHeaderOk).toBe(true);
  });

  test('T5.10: narrow 320/390px and 200% zoom layouts, LTR/RTL, focus rings, and single-pointer drag alternatives', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);

    const viewports = [
      { width: 320, height: 640, dir: 'ltr' as const, zoom200: false },
      { width: 390, height: 844, dir: 'ltr' as const, zoom200: false },
      { width: 320, height: 640, dir: 'rtl' as const, zoom200: false },
      { width: 320, height: 640, dir: 'ltr' as const, zoom200: true },
    ];

    try {
      for (const vp of viewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.evaluate(
          async ({ dir, zoom200 }) => {
            document.documentElement.dir = dir;
            document.documentElement.style.fontSize = zoom200 ? '200%' : '';
            document.body.style.margin = '0';
            document.body.style.padding = '0';

            const prevTable = (window as unknown as { __t510Table?: { destroy?: () => void } }).__t510Table;
            prevTable?.destroy?.();

            const { Table } = await import('/packages/table/src/index.ts');
            let host = document.getElementById('t510-host');
            if (!host) {
              host = document.createElement('div');
              host.id = 't510-host';
              document.body.appendChild(host);
            }
            host.innerHTML = '';
            host.style.width = '100%';
            host.style.maxWidth = '100%';
            host.style.boxSizing = 'border-box';

            const rows = Array.from({ length: 12 }, (_, idx) => ({
              id: `R-${idx + 1}`,
              region: idx % 2 === 0 ? 'North America' : 'Europe West',
              owner: `Owner ${idx + 1}`,
              amount: (idx + 1) * 250,
              notes: `Detailed operational note ${idx + 1}`,
            }));

            const table = new Table(host, {
              rows,
              rowKey: 'id',
              dir,
              columns: [
                { key: 'id', label: 'ID', width: 120, sortable: true },
                { key: 'region', label: 'Region', width: 160, sortable: true },
                { key: 'owner', label: 'Account Owner', width: 180, sortable: true, editable: true },
                { key: 'amount', label: 'Revenue Amount', width: 160, sortable: true, editable: true },
                { key: 'notes', label: 'Operational Notes', width: 220, sortable: true },
              ],
              height: 300,
              searchable: true,
              findable: true,
              columnFilters: true,
              filterPopovers: true,
              headerMenus: true,
              groupPanel: true,
              groupBy: ['region'],
              groupDefaultExpanded: -1,
              pagination: { pageSize: 5 },
              initialState: {
                columnFilters: {
                  region: { type: 'text', operator: 'eq', value: 'North America' },
                },
              },
              editable: true,
              editMode: 'batch',
            });
            (window as unknown as { __t510Table?: { destroy?: () => void } }).__t510Table = table;
            table.startCellEdit('R-1', 'owner');
            const editInput = host.querySelector<HTMLInputElement>('[data-pt-row-key="R-1"] input');
            if (editInput) {
              editInput.value = 'Owner Updated';
              editInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            }
          },
          { dir: vp.dir, zoom200: vp.zoom200 },
        );

        const layoutAudit = await page.evaluate((vw) => {
          const root = document.querySelector('.pt-table-root') as HTMLElement | null;
          const scroller = document.querySelector('.pt-table-scroller') as HTMLElement | null;
          const controls = document.querySelector('.pt-table-controls') as HTMLElement | null;
          const groupPanel = document.querySelector('[data-pt-group-panel="true"]') as HTMLElement | null;
          const chips = document.querySelector('[data-pt-filter-chips="true"]') as HTMLElement | null;
          const pagination = document.querySelector('[data-pt-pagination="true"]') as HTMLElement | null;
          const draftBar = document.querySelector('[data-pt-draft-bar="true"]') as HTMLElement | null;
          const saveBtn = document.querySelector('[data-pt-draft-save="true"]') as HTMLElement | null;
          if (!root || !scroller || !controls || !groupPanel || !chips || !pagination || !draftBar || !saveBtn) {
            return { missing: true };
          }
          const outsideScroller =
            !scroller.contains(controls) &&
            !scroller.contains(groupPanel) &&
            !scroller.contains(chips) &&
            !scroller.contains(pagination) &&
            !scroller.contains(draftBar) &&
            !scroller.contains(saveBtn);

          const checkWithin = (el: HTMLElement) => {
            const r = el.getBoundingClientRect();
            return r.left >= -1 && r.right <= vw + 1;
          };

          const buttons = Array.from(
            root.querySelectorAll(
              '.pt-table-controls button, .pt-table-controls summary, [data-pt-pagination] button, [data-pt-filter-chips] button, [data-pt-group-panel] button, [data-pt-draft-bar] button',
            ),
          ) as HTMLElement[];
          const undersized = buttons
            .filter((b) => b.offsetParent !== null)
            .map((b) => {
              const r = b.getBoundingClientRect();
              return { text: b.textContent?.trim() || b.getAttribute('aria-label') || '', w: r.width, h: r.height };
            })
            .filter((m) => m.w < 23.5 || m.h < 23.5);

          return {
            missing: false,
            outsideScroller,
            scrollerOverflowsX: scroller.scrollWidth > scroller.clientWidth,
            rootOk: checkWithin(root),
            controlsOk: checkWithin(controls),
            groupPanelOk: checkWithin(groupPanel),
            chipsOk: checkWithin(chips),
            paginationOk: checkWithin(pagination),
            saveBtnOk: checkWithin(saveBtn),
            undersized,
          };
        }, vp.width);

        expect(layoutAudit.missing).toBe(false);
        expect(layoutAudit.outsideScroller).toBe(true);
        expect(layoutAudit.scrollerOverflowsX).toBe(true);
        expect(layoutAudit.rootOk).toBe(true);
        expect(layoutAudit.controlsOk).toBe(true);
        expect(layoutAudit.groupPanelOk).toBe(true);
        expect(layoutAudit.chipsOk).toBe(true);
        expect(layoutAudit.paginationOk).toBe(true);
        expect(layoutAudit.saveBtnOk).toBe(true);
        expect(layoutAudit.undersized).toEqual([]);

        // Open Columns menu & check viewport bounds + button targets
        const colSummary = page.locator('.pt-table-controls summary');
        await colSummary.click();
        const colMenuAudit = await page.evaluate((vw) => {
          const menu = document.querySelector('[data-pt-columns-menu="true"]') as HTMLElement | null;
          if (!menu) return { open: false, within: false, undersized: [] as string[] };
          const r = menu.getBoundingClientRect();
          const btns = Array.from(menu.querySelectorAll('button')).map((b) => {
            const br = b.getBoundingClientRect();
            return { label: b.getAttribute('aria-label') || b.textContent || '', w: br.width, h: br.height };
          });
          return {
            open: true,
            within: r.left >= 0 && r.right <= vw + 1 && r.top >= 0 && r.bottom <= window.innerHeight + 1,
            undersized: btns.filter((b) => b.w < 23.5 || b.h < 23.5).map((b) => `${b.label}:${b.w}x${b.h}`),
          };
        }, vp.width);
        expect(colMenuAudit.open).toBe(true);
        expect(colMenuAudit.within).toBe(true);
        expect(colMenuAudit.undersized).toEqual([]);
        await colSummary.click();

        // Open Header menu on rightmost visible header and verify viewport clamping
        await page.locator('[data-pt-header-menu-btn]').first().click();
        const headerMenuBounds = await page.evaluate((vw) => {
          const menu = document.querySelector('[data-pt-header-menu]') as HTMLElement | null;
          if (!menu) return { open: false, within: false };
          const r = menu.getBoundingClientRect();
          return {
            open: true,
            within: r.left >= 0 && r.right <= vw + 1 && r.top >= 0 && r.bottom <= window.innerHeight + 1,
          };
        }, vp.width);
        expect(headerMenuBounds.open).toBe(true);
        expect(headerMenuBounds.within).toBe(true);

        // Close header menu via Escape and verify filter popover clamps within viewport
        await page.keyboard.press('Escape');
        await page.locator('[data-pt-filter-popover-btn]').first().click();
        const filterBounds = await page.evaluate((vw) => {
          const pop = document.querySelector('[data-pt-filter-popover]') as HTMLElement | null;
          if (!pop) return { open: false, within: false };
          const r = pop.getBoundingClientRect();
          return {
            open: true,
            within: r.left >= 0 && r.right <= vw + 1 && r.top >= 0 && r.bottom <= window.innerHeight + 1,
          };
        }, vp.width);
        expect(filterBounds.open).toBe(true);
        expect(filterBounds.within).toBe(true);
        await page.keyboard.press('Escape');
      }

      // Single-pointer drag alternatives + visible keyboard focus verification at 320px
      await page.setViewportSize({ width: 320, height: 640 });
      await page.evaluate(() => {
        document.documentElement.dir = 'ltr';
        document.documentElement.style.fontSize = '';
      });

      const saveBtn = page.locator('[data-pt-draft-save="true"]');
      await saveBtn.focus();
      await page.keyboard.press('Tab');
      const focusInfo = await page.evaluate(() => {
        const active = document.activeElement as HTMLElement | null;
        if (!active) return { tag: '', outlineStyle: '', outlineWidth: '0px', matchesFocusVisible: false };
        const style = window.getComputedStyle(active);
        return {
          tag: active.tagName,
          outlineStyle: style.outlineStyle,
          outlineWidth: style.outlineWidth,
          matchesFocusVisible: active.matches(':focus-visible'),
        };
      });
      expect(focusInfo.matchesFocusVisible).toBe(true);
      expect(focusInfo.outlineStyle).not.toBe('none');
      expect(Number.parseFloat(focusInfo.outlineWidth)).toBeGreaterThanOrEqual(1);

      const widthBefore = await page.evaluate(() => {
        const cell = document.querySelector('[data-pt-header-col-key="id"]') as HTMLElement | null;
        return cell ? cell.getBoundingClientRect().width : 0;
      });
      await page.locator('[data-pt-header-menu-btn="id"]').click();
      await page.locator('[data-pt-header-menu-item="widen-col"]').click();
      const widthAfterWiden = await page.evaluate(() => {
        const cell = document.querySelector('[data-pt-header-col-key="id"]') as HTMLElement | null;
        return cell ? cell.getBoundingClientRect().width : 0;
      });
      expect(widthAfterWiden).toBeGreaterThan(widthBefore);

      await page.locator('[data-pt-header-menu-btn="id"]').click();
      await page.locator('[data-pt-header-menu-item="narrow-col"]').click();
      const widthAfterNarrow = await page.evaluate(() => {
        const cell = document.querySelector('[data-pt-header-col-key="id"]') as HTMLElement | null;
        return cell ? cell.getBoundingClientRect().width : 0;
      });
      expect(widthAfterNarrow).toBeLessThan(widthAfterWiden);

      // Move column later without pointer drag
      const orderBeforeMove = await page.evaluate(() =>
        Array.from(document.querySelectorAll('[data-pt-header-col-key]')).map((el) =>
          el.getAttribute('data-pt-header-col-key'),
        ),
      );
      await page.locator('[data-pt-header-menu-btn="id"]').click();
      await page.locator('[data-pt-header-menu-item="move-col-next"]').click();
      const orderAfterMove = await page.evaluate(() =>
        Array.from(document.querySelectorAll('[data-pt-header-col-key]')).map((el) =>
          el.getAttribute('data-pt-header-col-key'),
        ),
      );
      expect(orderAfterMove.indexOf('id')).toBeGreaterThan(orderBeforeMove.indexOf('id'));

      // Toggle grouping without dragging to group dropzone
      await page.locator('[data-pt-header-menu-btn="owner"]').click();
      await page.locator('[data-pt-header-menu-item="toggle-group"]').click();
      await expect(page.locator('[data-pt-group-pill="owner"]')).toBeVisible();
    } finally {
      await page.evaluate(() => {
        document.documentElement.dir = 'ltr';
        document.documentElement.style.fontSize = '';
      });
      await page.setViewportSize({ width: 1280, height: 720 });
    }

    expect(errors).toEqual([]);
  });
});
