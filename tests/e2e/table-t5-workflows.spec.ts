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
});
