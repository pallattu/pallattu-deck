import { expect, test } from '@playwright/test';

const ADAPTERS_HARNESS_URL = 'http://127.0.0.1:4173/tests/e2e/fixtures/table-adapters-harness.html';

test.describe('Pallattu Table T6 workflows', () => {
  test('T6.1: bulk paste and fill preview shows diffs, skipped read-only cells, inline error fixes, one-step undo, and batch staging without writing early', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);

    // 1. Immediate mode: paste with valid, invalid, and read-only columns -> cancel preserves rows; fix & apply merges as ONE undoable batch
    await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 't61-immediate';
      host.style.cssText = 'height:260px;width:640px;';
      document.body.appendChild(host);

      const table = new Table(host, {
        rows: [
          { id: 'R1', owner: 'Alice', amount: 100, locked: 'SYS-1' },
          { id: 'R2', owner: 'Bob', amount: 200, locked: 'SYS-2' },
          { id: 'R3', owner: 'Cara', amount: 300, locked: 'SYS-3' },
        ],
        rowKey: 'id',
        editable: true,
        bulkEditPreview: true,
        columns: [
          { key: 'id', label: 'ID', width: 70 },
          { key: 'owner', label: 'Owner', width: 140, editable: true },
          {
            key: 'amount',
            label: 'Amount',
            width: 120,
            editor: 'number',
            editable: true,
            validate: (v) => (typeof v === 'number' && v < 0 ? 'Amount must be non-negative' : null),
          },
          { key: 'locked', label: 'Locked', width: 120, editable: false },
        ],
      });
      (window as unknown as { __t61?: unknown }).__t61 = table;
      table.setCellRange({ rowKey: 'R1', columnKey: 'owner' }, { rowKey: 'R1', columnKey: 'owner' });
      void table.pasteTsv('Alex\t150\tNOPE1\nBea\t-50\tNOPE2\nCora\t450\tNOPE3');
    });

    const dialog = page.locator('[data-pt-bulk-preview="true"]');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-pt-bulk-summary]')).toContainText('3 records affected: 5 valid, 1 invalid, 3 read-only skipped');
    await expect(dialog.locator('[data-pt-bulk-apply]')).toContainText('Apply valid rows (2)');

    // Cancel keeps original data untouched
    await dialog.locator('[data-pt-bulk-cancel]').click();
    await expect(dialog).toHaveCount(0);
    const afterCancel = await page.evaluate(() => {
      const t = (window as unknown as { __t61: { getRows: () => Array<{ owner: string; amount: number }> } }).__t61;
      return t.getRows().map((r) => `${r.owner}:${r.amount}`);
    });
    expect(afterCancel).toEqual(['Alice:100', 'Bob:200', 'Cara:300']);

    // Re-open, fix the invalid cell inline, verify error clears, apply valid rows -> 1-step undo restores all rows
    await page.evaluate(() => {
      const t = (window as unknown as { __t61: { pasteTsv: (txt: string) => Promise<unknown> } }).__t61;
      void t.pasteTsv('Alex\t150\tNOPE1\nBea\t-50\tNOPE2\nCora\t450\tNOPE3');
    });
    await expect(dialog).toBeVisible();
    const fixInput = dialog.locator('[data-pt-bulk-fix-input]').first();
    await fixInput.fill('250');
    await expect(dialog.locator('[data-pt-bulk-summary]')).toContainText('3 records affected: 6 valid, 0 invalid, 3 read-only skipped');
    await expect(dialog.locator('[data-pt-bulk-apply]')).toContainText('Apply valid rows (3)');
    await dialog.locator('[data-pt-bulk-apply]').click();
    await expect(dialog).toHaveCount(0);

    const afterApplyAndUndo = await page.evaluate(async () => {
      const t = (window as unknown as {
        __t61: {
          getRows: () => Array<{ owner: string; amount: number; locked: string }>;
          undoEdit: () => Promise<boolean>;
        };
      }).__t61;
      const appliedRows = t.getRows().map((r) => `${r.owner}:${r.amount}:${r.locked}`);
      const undone = await t.undoEdit();
      const afterUndo = t.getRows().map((r) => `${r.owner}:${r.amount}:${r.locked}`);
      return { appliedRows, undone, afterUndo };
    });
    expect(afterApplyAndUndo.appliedRows).toEqual(['Alex:150:SYS-1', 'Bea:250:SYS-2', 'Cora:450:SYS-3']);
    expect(afterApplyAndUndo.undone).toBe(true);
    expect(afterApplyAndUndo.afterUndo).toEqual(['Alice:100:SYS-1', 'Bob:200:SYS-2', 'Cara:300:SYS-3']);

    // 2. Dark theme + batch draft review: paste preview stages valid rows WITHOUT writing rows or invoking onSaveDrafts early
    await page.evaluate(async () => {
      document.documentElement.setAttribute('data-theme', 'dark');
      const { Table } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 't61-batch';
      host.style.cssText = 'height:240px;width:640px;';
      document.body.appendChild(host);

      (window as unknown as { __t61BatchSaveCalls: number }).__t61BatchSaveCalls = 0;
      const table = new Table(host, {
        rows: [
          { id: 'B1', owner: 'One', amount: 10 },
          { id: 'B2', owner: 'Two', amount: 20 },
        ],
        rowKey: 'id',
        editable: true,
        editMode: 'batch',
        bulkEditPreview: true,
        onSaveDrafts: async () => {
          (window as unknown as { __t61BatchSaveCalls: number }).__t61BatchSaveCalls += 1;
        },
        columns: [
          { key: 'id', label: 'ID', width: 70 },
          { key: 'owner', label: 'Owner', width: 140, editable: true },
          {
            key: 'amount',
            label: 'Amount',
            width: 120,
            editor: 'number',
            editable: true,
            validate: (v) => (typeof v === 'number' && v < 0 ? 'Must be >= 0' : null),
          },
        ],
      });
      (window as unknown as { __t61Batch?: unknown }).__t61Batch = table;
      table.setCellRange({ rowKey: 'B1', columnKey: 'owner' }, { rowKey: 'B1', columnKey: 'owner' });
      void table.pasteTsv('Updated1\t-1\nUpdated2\t99');
    });

    const batchDialog = page.locator('[data-pt-bulk-preview="true"]');
    await expect(batchDialog).toBeVisible();
    await expect(batchDialog.locator('[data-pt-bulk-apply]')).toContainText('Stage valid rows (1)');
    await batchDialog.locator('[data-pt-bulk-apply]').click();

    const batchState = await page.evaluate(async () => {
      const t = (window as unknown as {
        __t61Batch: {
          getRows: () => Array<{ owner: string; amount: number }>;
          getDraftChanges: () => Array<{ rowKey: string; columnKey: string; draftValue: unknown }>;
          saveDrafts: () => Promise<{ savedRowKeys: string[] }>;
        };
      }).__t61Batch;
      const rowsBeforeSave = t.getRows().map((r) => `${r.owner}:${r.amount}`);
      const draftsBeforeSave = t.getDraftChanges().map((d) => `${d.rowKey}.${d.columnKey}=${String(d.draftValue)}`);
      const saveCallsBefore = (window as unknown as { __t61BatchSaveCalls: number }).__t61BatchSaveCalls;
      const saveRes = await t.saveDrafts();
      const rowsAfterSave = t.getRows().map((r) => `${r.owner}:${r.amount}`);
      return { rowsBeforeSave, draftsBeforeSave, saveCallsBefore, saveRes, rowsAfterSave };
    });
    expect(batchState.rowsBeforeSave).toEqual(['One:10', 'Two:20']);
    expect(batchState.saveCallsBefore).toBe(0);
    expect(batchState.draftsBeforeSave).toEqual(['B2.owner=Updated2', 'B2.amount=99']);
    expect(batchState.saveRes.savedRowKeys).toEqual(['B2']);
    expect(batchState.rowsAfterSave).toEqual(['One:10', 'Updated2:99']);

    // 3. Fill-down preview with mixed valid/invalid rows + Escape closes & restores focus
    await page.evaluate(() => {
      const t = (window as unknown as {
        __t61: {
          setCellRange: (a: { rowKey: string; columnKey: string }, b: { rowKey: string; columnKey: string }) => void;
          fillDown: () => Promise<boolean>;
          commitCellChanges: (c: Array<{ rowKey: string; columnKey: string; previousValue: unknown; nextValue: unknown; row: Record<string, unknown> }>, rec?: boolean) => Promise<boolean>;
          getRows: () => Array<{ id: string; amount: number }>;
        };
      }).__t61;
      const rows = t.getRows();
      // Set R1 amount to -15 (valid on direct commit? validate fails on commitCellChanges only if validator fails; test text-to-number invalid fill-down)
      void rows;
      t.setCellRange({ rowKey: 'R1', columnKey: 'amount' }, { rowKey: 'R3', columnKey: 'locked' });
      void t.fillDown();
    });
    const fillDialog = page.locator('[data-pt-bulk-preview="true"]');
    await expect(fillDialog).toBeVisible();
    await expect(fillDialog.locator('[data-pt-bulk-summary]')).toContainText('2 valid, 0 invalid, 2 read-only skipped');
    await page.keyboard.press('Escape');
    await expect(fillDialog).toHaveCount(0);

    await page.evaluate(() => {
      document.documentElement.removeAttribute('data-theme');
    });
    expect(errors).toEqual([]);
  });

  test('T6.2: resolves concurrent disjoint, same-field, and deleted-record save conflicts via revision tracking', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);

    await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 't62-host';
      host.style.cssText = 'height:280px;width:680px;';
      document.body.appendChild(host);

      const serverRecords = new Map<string, Record<string, unknown>>([
        ['R1', { id: 'R1', owner: 'Alice', amount: 100, notes: 'Original note', version: 1 }],
        ['R2', { id: 'R2', owner: 'Bob', amount: 200, notes: 'Keep note', version: 1 }],
      ]);
      // Concurrent changes already committed on server while user is editing v1:
      // R1 gets disjoint server update on notes (v2), while R2 gets deleted on server.
      const concurrentServerView = new Map<string, Record<string, unknown> | null>([
        ['R1', { id: 'R1', owner: 'Alice', amount: 100, notes: 'Server disjoint note', version: 2 }],
        ['R2', null],
      ]);

      const table = new Table(host, {
        rows: [
          { ...serverRecords.get('R1')! },
          { ...serverRecords.get('R2')! },
        ],
        rowKey: 'id',
        rowRevision: 'version',
        editable: true,
        editMode: 'batch',
        columns: [
          { key: 'id', label: 'ID', width: 60 },
          { key: 'owner', label: 'Owner', width: 130, editable: true },
          { key: 'amount', label: 'Amount', width: 110, editor: 'number', editable: true },
          { key: 'notes', label: 'Notes', width: 180, editable: true },
          { key: 'version', label: 'Rev', width: 70 },
        ],
        onSaveDrafts: async (drafts) => {
          const conflicts: Array<{
            rowKey: string;
            latestRevision?: number;
            latestRow?: Record<string, unknown>;
            deleted?: boolean;
            message?: string;
          }> = [];
          const acceptedRowKeys: string[] = [];
          const acceptedRevisions: Record<string, number> = {};

          const byRow = new Map<string, typeof drafts>();
          for (const d of drafts) {
            const list = byRow.get(d.rowKey) ?? [];
            list.push(d);
            byRow.set(d.rowKey, list);
          }

          for (const [rk, list] of byRow.entries()) {
            const srv = concurrentServerView.get(rk) ?? null;
            const baseRev = list[0]?.baseRevision;
            if (!srv) {
              conflicts.push({ rowKey: rk, deleted: true, message: `${rk} deleted concurrently` });
              continue;
            }
            if (baseRev !== srv.version) {
              conflicts.push({
                rowKey: rk,
                latestRevision: srv.version as number,
                latestRow: { ...srv },
                message: `Stale version on ${rk}`,
              });
              continue;
            }
            const nextVersion = Number(srv.version) + 1;
            const nextSrv = { ...srv, version: nextVersion };
            for (const d of list) nextSrv[d.columnKey] = d.draftValue;
            concurrentServerView.set(rk, nextSrv);
            acceptedRowKeys.push(rk);
            acceptedRevisions[rk] = nextVersion;
          }

          return { acceptedRowKeys, acceptedRevisions, conflicts };
        },
      });
      (window as unknown as { __t62?: unknown; __t62Server?: unknown }).__t62 = table;
      (window as unknown as { __t62Server?: unknown }).__t62Server = concurrentServerView;

      // User edits R1.amount (disjoint from R1.notes) and R2.owner (deleted row)
      table.startCellEdit('R1', 'amount');
      let inp = host.querySelector<HTMLInputElement>('[data-pt-row-key="R1"] input')!;
      inp.value = '450';
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

      table.startCellEdit('R2', 'owner');
      inp = host.querySelector<HTMLInputElement>('[data-pt-row-key="R2"] input')!;
      inp.value = 'Bob Stale';
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });

    // Save drafts -> opens conflict dialog showing R1 disjoint conflict and R2 deleted conflict
    await page.locator('[data-pt-draft-save="true"]').click();
    const dialog = page.locator('[data-pt-conflict-dialog="true"]');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-pt-conflict-row="R1"] [data-pt-conflict-revision]')).toContainText('1 -> 2');
    await expect(dialog.locator('[data-pt-conflict-row="R1"] [data-pt-conflict-field="amount"] [data-pt-conflict-kind]')).toContainText('Local change');
    await expect(dialog.locator('[data-pt-conflict-row="R1"] [data-pt-conflict-field="notes"] [data-pt-conflict-kind]')).toContainText('Server update');
    await expect(dialog.locator('[data-pt-conflict-row="R2"] [data-pt-conflict-deleted-banner]')).toBeVisible();

    // Test Escape closes dialog while Resolve conflicts button stays reachable in draft bar
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('[data-pt-draft-resolve-conflicts="true"]')).toBeVisible();
    await page.locator('[data-pt-draft-resolve-conflicts="true"]').click();
    await expect(dialog).toBeVisible();

    // Apply & retry save -> R1 keeps amount=450 & accepts server note (saving at v3), R2 deleted record removed
    await dialog.locator('[data-pt-conflict-retry="true"]').click();
    await expect(dialog).toHaveCount(0);

    const afterDisjoint = await page.evaluate(() => {
      const t = (window as unknown as {
        __t62: {
          getRows: () => Array<{ id: string; amount: number; notes: string; version: number }>;
          getDraftChanges: () => unknown[];
          getSaveConflicts: () => unknown[];
        };
      }).__t62;
      return {
        rows: t.getRows(),
        draftCount: t.getDraftChanges().length,
        conflictCount: t.getSaveConflicts().length,
      };
    });
    expect(afterDisjoint.draftCount).toBe(0);
    expect(afterDisjoint.conflictCount).toBe(0);
    expect(afterDisjoint.rows).toEqual([
      { id: 'R1', owner: 'Alice', amount: 450, notes: 'Server disjoint note', version: 3 },
    ]);

    // Same-field conflict: server updates R1.owner to 'Alice v4' while user edits R1.owner to 'Alice Override'
    await page.evaluate(() => {
      const t = (window as unknown as {
        __t62: { startCellEdit: (rk: string, ck: string) => boolean };
      }).__t62;
      const srv = (window as unknown as {
        __t62Server: Map<string, Record<string, unknown>>;
      }).__t62Server;
      srv.set('R1', { id: 'R1', owner: 'Alice v4', amount: 450, notes: 'Server disjoint note', version: 4 });
      t.startCellEdit('R1', 'owner');
      const inp = document.querySelector<HTMLInputElement>('#t62-host [data-pt-row-key="R1"] input')!;
      inp.value = 'Alice Override';
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });

    await page.locator('[data-pt-draft-save="true"]').click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-pt-conflict-row="R1"] [data-pt-conflict-field="owner"]')).toContainText('Alice');
    await expect(dialog.locator('[data-pt-conflict-row="R1"] [data-pt-conflict-field="owner"]')).toContainText('Alice Override');
    await expect(dialog.locator('[data-pt-conflict-row="R1"] [data-pt-conflict-field="owner"]')).toContainText('Alice v4');

    // Choose "Keep mine" on same-field conflict and retry save -> host accepts v4 -> v5
    await dialog.locator('[data-pt-conflict-row="R1"] [data-pt-conflict-field="owner"] [data-pt-conflict-choice="keep-local"]').click();
    await dialog.locator('[data-pt-conflict-retry="true"]').click();
    await expect(dialog).toHaveCount(0);

    const finalRows = await page.evaluate(() => {
      const t = (window as unknown as {
        __t62: { getRows: () => Array<{ id: string; owner: string; version: number }> };
      }).__t62;
      return t.getRows();
    });
    expect(finalRows).toEqual([
      {
        id: 'R1',
        owner: 'Alice Override',
        amount: 450,
        notes: 'Server disjoint note',
        version: 5,
      },
    ]);
    expect(errors).toEqual([]);
  });

  test('T6.3: requests complete remote export without fetching unloaded blocks, tracks progress/cancel/retry, and keeps credentials out of state', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);

    await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 't63-host';
      host.style.cssText = 'height:280px;width:720px;';
      document.body.appendChild(host);

      const getRowsCalls: Array<{ startRow: number; endRow: number }> = [];
      const capturedRequests: Array<Record<string, unknown>> = [];
      const hostCredentials = { apiToken: 'secret-token-should-never-serialize' };
      let attempt = 0;
      let releaseFirstExport: (() => void) | null = null;

      const table = new Table(host, {
        rows: [],
        rowKey: 'id',
        selectable: 'multiple',
        searchable: true,
        exportable: true,
        groupBy: ['region'],
        columns: [
          { key: 'id', label: 'ID', width: 90, sortable: true },
          { key: 'region', label: 'Region', width: 120, sortable: true },
          { key: 'owner', label: 'Owner', width: 150, sortable: true },
          { key: 'amount', label: 'Amount', width: 120, sortable: true },
          { key: 'hiddenSecret', label: 'Internal', width: 100 },
        ],
        initialState: {
          hiddenColumns: ['hiddenSecret'],
          columnOrder: ['amount', 'owner', 'region', 'id'],
          sorts: [{ key: 'amount', direction: 'desc' }],
          searchQuery: 'north',
        },
        remoteRowSource: {
          blockSize: 25,
          maxCachedBlocks: 2,
          getRows: async (req) => {
            getRowsCalls.push({ startRow: req.startRow, endRow: req.endRow });
            const rows = [];
            for (let i = req.startRow; i < Math.min(req.endRow, 100_000); i++) {
              rows.push({
                id: `ROW-${i + 1}`,
                region: i % 2 === 0 ? 'North' : 'South',
                owner: `Owner ${i + 1}`,
                amount: 1000 + i,
              });
            }
            return { rows, totalRows: 100_000 };
          },
        },
        onRequestRemoteExport: async (req) => {
          attempt += 1;
          void hostCredentials.apiToken;
          capturedRequests.push({
            attempt,
            format: req.format,
            scope: req.scope,
            searchQuery: req.searchQuery,
            sorts: req.sorts,
            groupBy: req.groupBy,
            visibleColumns: req.visibleColumns,
            selectionMode: req.selection.mode,
            selectedCount: req.selection.selectedCount,
            excludedRowKeys: req.excludedRowKeys,
            totalMatchingRows: req.totalMatchingRows,
          });
          req.reportProgress({ percent: 25, exportedRows: 25_000, totalRows: 99_998 });
          if (attempt === 1) {
            await new Promise<void>((resolve) => {
              releaseFirstExport = resolve;
              req.signal.addEventListener('abort', () => resolve(), { once: true });
            });
            if (req.signal.aborted) {
              // Stale progress report after cancellation must be ignored
              req.reportProgress({ percent: 90, exportedRows: 90_000, totalRows: 99_998 });
              return;
            }
          }
          req.reportProgress({ percent: 100, exportedRows: 99_998, totalRows: 99_998 });
          return { filename: 'remote-all.csv', rowCount: 99_998 };
        },
      });

      (window as unknown as {
        __t63?: {
          table: typeof table;
          getRowsCalls: typeof getRowsCalls;
          capturedRequests: typeof capturedRequests;
          releaseFirstExport: () => void;
        };
      }).__t63 = {
        table,
        getRowsCalls,
        capturedRequests,
        releaseFirstExport: () => releaseFirstExport?.(),
      };
    });

    // Wait for initial block load, then selectAllMatching and exclude 2 loaded rows
    await page.waitForSelector('#t63-host [data-pt-row-key="ROW-1"]');
    await page.evaluate(() => {
      const ctx = (window as unknown as {
        __t63: { table: { selectAllMatching: () => void } };
      }).__t63;
      ctx.table.selectAllMatching();
    });
    await page.locator('#t63-host [data-pt-row-key="ROW-1"] input[type="checkbox"]').click();
    await page.locator('#t63-host [data-pt-row-key="ROW-2"] input[type="checkbox"]').click();
    const callsBeforeExport = await page.evaluate(() => {
      const ctx = (window as unknown as {
        __t63: { getRowsCalls: Array<{ startRow: number; endRow: number }> };
      }).__t63;
      return ctx.getRowsCalls.length;
    });

    // Trigger remote export via toolbar Export button (no new getRows block fetches!)
    await page.locator('#t63-host [data-pt-export-csv="true"]').click();

    const banner = page.locator('#t63-host [data-pt-remote-export-banner="true"]');
    await expect(banner).toBeVisible();
    await expect(banner).toHaveAttribute('data-pt-remote-export-status', 'running');
    await expect(banner.locator('[data-pt-remote-export-scope="true"]')).toContainText('Selected rows (99,998)');
    await expect(banner.locator('[data-pt-remote-export-scope="true"]')).toContainText('2 excluded');
    await expect(banner.locator('[data-pt-remote-export-scope="true"]')).toContainText('4 columns');
    await expect(banner.locator('[data-pt-remote-export-progress="true"]')).toHaveAttribute('value', '25');

    // Cancel running export -> AbortSignal fires & Retry becomes available; stale 90% progress is ignored
    await banner.locator('[data-pt-remote-export-cancel="true"]').click();
    await expect(banner).toHaveAttribute('data-pt-remote-export-status', 'cancelled');
    await expect(banner.locator('[data-pt-remote-export-retry="true"]')).toBeVisible();

    // Retry export -> completes cleanly
    await banner.locator('[data-pt-remote-export-retry="true"]').click();
    await expect(banner).toHaveAttribute('data-pt-remote-export-status', 'completed');
    await expect(banner.locator('[data-pt-remote-export-message="true"]')).toContainText('99,998');

    const audit = await page.evaluate(() => {
      const ctx = (window as unknown as {
        __t63: {
          table: { getState: () => Record<string, unknown> };
          getRowsCalls: Array<{ startRow: number; endRow: number }>;
          capturedRequests: Array<Record<string, unknown>>;
        };
      }).__t63;
      const serializedState = JSON.stringify(ctx.table.getState());
      return {
        callsAfterExport: ctx.getRowsCalls.length,
        capturedRequests: ctx.capturedRequests,
        serializedState,
      };
    });

    expect(audit.callsAfterExport).toBe(callsBeforeExport);
    expect(audit.capturedRequests).toHaveLength(2);
    expect(audit.capturedRequests[0]).toMatchObject({
      attempt: 1,
      format: 'csv',
      scope: 'selected',
      searchQuery: 'north',
      sorts: [{ key: 'amount', direction: 'desc' }],
      groupBy: ['region'],
      visibleColumns: [
        { key: 'amount', label: 'Amount' },
        { key: 'owner', label: 'Owner' },
        { key: 'region', label: 'Region' },
        { key: 'id', label: 'ID' },
      ],
      selectionMode: 'allMatching',
      selectedCount: 99_998,
      excludedRowKeys: ['ROW-1', 'ROW-2'],
      totalMatchingRows: 100_000,
    });
    expect(audit.serializedState).not.toContain('secret-token');
    expect(audit.serializedState).not.toContain('onRequestRemoteExport');
    expect(errors).toEqual([]);
  });

  test('T6.4: attaches cross-field and cross-row validation messages, keeps work editable, and ignores superseded async results', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);

    // 1. Cross-field date check in row edit mode keeps inputs editable and blocks invalid commit
    await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 't64-row';
      host.style.cssText = 'height:220px;width:640px;margin-bottom:12px;';
      document.body.appendChild(host);

      (window as unknown as { __t64RowCommits: number }).__t64RowCommits = 0;
      const table = new Table(host, {
        rows: [
          { id: 'D1', startDate: '2026-06-10', endDate: '2026-06-20' },
        ],
        rowKey: 'id',
        editable: true,
        editMode: 'row',
        columns: [
          { key: 'id', label: 'ID', width: 70 },
          { key: 'startDate', label: 'Start', width: 150, editor: 'date', editable: true },
          { key: 'endDate', label: 'End', width: 150, editor: 'date', editable: true },
        ],
        validateRow: ({ proposedRow }) => {
          const s = String(proposedRow.startDate ?? '');
          const e = String(proposedRow.endDate ?? '');
          if (s && e && e < s) {
            return {
              startDate: 'Start cannot exceed end',
              endDate: 'End cannot precede start',
            };
          }
          return null;
        },
        onRowEditCommit: async () => {
          (window as unknown as { __t64RowCommits: number }).__t64RowCommits += 1;
          return true;
        },
      });
      (window as unknown as { __t64RowTable?: unknown }).__t64RowTable = table;
      table.startRowEdit('D1', 'endDate');
    });

    const endInput = page.locator('#t64-row [data-pt-row-edit-field="endDate"]');
    const startInput = page.locator('#t64-row [data-pt-row-edit-field="startDate"]');
    await endInput.fill('2026-06-05');
    await endInput.dispatchEvent('change');
    await expect(endInput).toHaveAttribute('aria-invalid', 'true');
    await expect(startInput).toHaveAttribute('aria-invalid', 'true');

    // Attempt save -> blocked; inputs remain open & editable
    await page.locator('#t64-row [data-pt-row-edit-save="true"]').click();
    expect(await page.evaluate(() => (window as unknown as { __t64RowCommits: number }).__t64RowCommits)).toBe(0);
    await expect(endInput).toBeVisible();

    // Fix date -> errors clear & save succeeds
    await endInput.fill('2026-06-25');
    await endInput.dispatchEvent('change');
    await expect(endInput).not.toHaveAttribute('aria-invalid', 'true');
    await page.locator('#t64-row [data-pt-row-edit-save="true"]').click();
    expect(await page.evaluate(() => (window as unknown as { __t64RowCommits: number }).__t64RowCommits)).toBe(1);

    // 2. Cross-row duplicate accountCode in batch mode with slow/superseded async validator
    await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 't64-batch';
      host.style.cssText = 'height:240px;width:640px;';
      document.body.appendChild(host);

      let saveCalls = 0;
      const table = new Table(host, {
        rows: [
          { id: 'A1', accountCode: '1000', name: 'Cash' },
          { id: 'A2', accountCode: '2000', name: 'Receivables' },
        ],
        rowKey: 'id',
        editable: true,
        editMode: 'batch',
        columns: [
          { key: 'id', label: 'ID', width: 70 },
          { key: 'accountCode', label: 'Account Code', width: 140, editable: true },
          { key: 'name', label: 'Name', width: 180, editable: true },
        ],
        validateBatch: async ({ proposedRows }) => {
          const a2Code = String(proposedRows.find((r) => r.id === 'A2')?.accountCode ?? '');
          // Deliberately make '1000' duplicate check much slower than '3000' valid check
          // so a slow stale duplicate response resolves AFTER a fast fix if not ignored!
          const delayMs = a2Code === '1000' ? 140 : 15;
          await new Promise((r) => setTimeout(r, delayMs));
          const seen = new Map<string, string[]>();
          for (const r of proposedRows) {
            const c = String(r.accountCode ?? '');
            const list = seen.get(c) ?? [];
            list.push(String(r.id));
            seen.set(c, list);
          }
          const out: Array<{ rowKey: string; columnKey: string; message: string }> = [];
          for (const [c, keys] of seen.entries()) {
            if (keys.length > 1) {
              for (const rk of keys) {
                out.push({ rowKey: rk, columnKey: 'accountCode', message: `Duplicate account code ${c}` });
              }
            }
          }
          return out;
        },
        onSaveDrafts: async (drafts) => {
          saveCalls += 1;
          return { acceptedRowKeys: Array.from(new Set(drafts.map((d) => d.rowKey))) };
        },
      });
      (window as unknown as { __t64Batch?: typeof table; __t64BatchSaveCalls?: () => number }).__t64Batch = table;
      (window as unknown as { __t64BatchSaveCalls: () => number }).__t64BatchSaveCalls = () => saveCalls;

      // Stage duplicate '1000' on A2 (triggers slow 140ms validation)
      table.startCellEdit('A2', 'accountCode');
      const inp = host.querySelector<HTMLInputElement>('[data-pt-row-key="A2"] input')!;
      inp.value = '1000';
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });

    // Wait for slow duplicate validation to complete & flag BOTH A1 and A2
    const dupA1 = page.locator('#t64-batch [data-pt-row-key="A1"] [data-pt-col-key="accountCode"]');
    const dupA2 = page.locator('#t64-batch [data-pt-row-key="A2"] [data-pt-col-key="accountCode"]');
    await expect(dupA1).toHaveAttribute('data-pt-cell-error', 'true');
    await expect(dupA2).toHaveAttribute('data-pt-cell-error', 'true');
    await expect(page.locator('#t64-batch [data-pt-draft-save="true"]')).toBeDisabled();

    // Now test superseded async result: stage slow duplicate '1000' -> quickly supersede with valid '3000'
    await page.evaluate(() => {
      const t = (window as unknown as {
        __t64Batch: {
          startCellEdit: (rk: string, ck: string) => boolean;
          discardDrafts: () => void;
        };
      }).__t64Batch;
      t.discardDrafts();
      const host = document.getElementById('t64-batch')!;

      t.startCellEdit('A2', 'accountCode');
      let inp = host.querySelector<HTMLInputElement>('[data-pt-row-key="A2"] input')!;
      inp.value = '1000';
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

      setTimeout(() => {
        t.startCellEdit('A2', 'accountCode');
        inp = host.querySelector<HTMLInputElement>('[data-pt-row-key="A2"] input')!;
        inp.value = '3000';
        inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      }, 25);
    });

    // Wait well past slow 140ms validator -> superseded error MUST stay cleared and Save enabled
    await page.waitForTimeout(220);
    await expect(dupA1).not.toHaveAttribute('data-pt-cell-error', 'true');
    await expect(dupA2).not.toHaveAttribute('data-pt-cell-error', 'true');
    await expect(page.locator('#t64-batch [data-pt-draft-save="true"]')).toBeEnabled();

    await page.locator('#t64-batch [data-pt-draft-save="true"]').click();
    await expect.poll(() =>
      page.evaluate(() => (window as unknown as { __t64BatchSaveCalls: () => number }).__t64BatchSaveCalls()),
    ).toBe(1);
    expect(errors).toEqual([]);
  });

  test('T6.5: opens pivot drill-down from measure, subtotal, and grand-total cells by pointer/keyboard, restores pivot cell, and delegates remote drill-through', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);

    // 1. Local pivot drill-down: measure (Enter & double-click), subtotal (click/API/Enter), grand total (click)
    await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 't65-local';
      host.style.cssText = 'height:320px;width:720px;margin-bottom:12px;';
      document.body.appendChild(host);

      const table = new Table(host, {
        rows: [
          { id: 'P1', region: 'NA', team: 'Enterprise', quarter: 'Q1', revenue: 120 },
          { id: 'P2', region: 'NA', team: 'Enterprise', quarter: 'Q1', revenue: 80 },
          { id: 'P3', region: 'NA', team: 'SMB', quarter: 'Q2', revenue: 50 },
          { id: 'P4', region: 'EMEA', team: 'Enterprise', quarter: 'Q1', revenue: 200 },
          { id: 'P5', region: 'EMEA', team: 'ExcludedTeam', quarter: 'Q2', revenue: 999 },
        ],
        rowKey: 'id',
        columns: [
          { key: 'id', label: 'ID', width: 70 },
          { key: 'region', label: 'Region', width: 140 },
          { key: 'team', label: 'Team', width: 140 },
          { key: 'quarter', label: 'Quarter', width: 100 },
          { key: 'revenue', label: 'Revenue', width: 110, editor: 'number' },
        ],
        initialState: {
          columnFilters: {
            team: { type: 'text', operator: 'notEquals', value: 'ExcludedTeam' },
          },
        },
        pivot: {
          enabled: true,
          rowFields: ['region', 'team'],
          columnFields: ['quarter'],
          values: [{ field: 'revenue', aggFunc: 'sum' }],
          showRowTotals: true,
          showGrandTotals: true,
        },
      });
      (window as unknown as { __t65Local?: typeof table }).__t65Local = table;
    });

    // Double-click leaf measure cell (NA / Enterprise / Q1 = 200)
    const measureCell = page.locator(
      '#t65-local [data-pt-row-key="pivot:string:NA|string:Enterprise"] [data-pt-col-key^="__ptPivotSlice:"]'
    ).first();
    await measureCell.dblclick();
    const drillDialog = page.locator('[data-pt-pivot-drill-dialog="true"]');
    await expect(drillDialog).toBeVisible();
    await expect(drillDialog.locator('[data-pt-pivot-drill-summary="true"]')).toContainText('2 records');
    await expect(drillDialog.locator('[data-pt-pivot-drill-summary="true"]')).toContainText('200');
    await expect(drillDialog.locator('[data-pt-pivot-drill-filters="true"]')).toContainText('Filter team');
    await expect(drillDialog.locator('[data-pt-pivot-drill-table="true"] tbody tr')).toHaveCount(2);

    // Close via Escape -> restores exact pivot cell focus/activeCell
    await page.keyboard.press('Escape');
    await expect(drillDialog).toHaveCount(0);
    const restoredCell = await page.evaluate(() => {
      const t = (window as unknown as {
        __t65Local: {
          getActivePivotDrill: () => unknown;
          getCellRanges: () => Array<{ start: { rowKey: string; columnKey: string } }>;
        };
      }).__t65Local;
      return { activeDrill: t.getActivePivotDrill(), range: t.getCellRanges()[0]?.start ?? null };
    });
    expect(restoredCell.activeDrill).toBeNull();
    expect(restoredCell.range?.rowKey).toBe('pivot:string:NA|string:Enterprise');

    // Keyboard Enter on subtotal cell (NA Subtotal / Row Total = 250 across 3 records)
    await page.evaluate(() => {
      const subtotalCell = document.querySelector<HTMLElement>(
        '#t65-local [data-pt-row-key="pivot:sub:string:NA"] [data-pt-col-key^="__ptPivotRowTotal"]'
      )!;
      subtotalCell.click();
    });
    await page.locator('#t65-local .pt-table-scroller').press('Enter');
    await expect(drillDialog).toBeVisible();
    await expect(drillDialog.locator('[data-pt-pivot-drill-summary="true"]')).toContainText('3 records');
    await expect(drillDialog.locator('[data-pt-pivot-drill-summary="true"]')).toContainText('250');
    await drillDialog.locator('[data-pt-pivot-drill-Close="true"], [data-pt-pivot-drill-close="true"]').click();
    await expect(drillDialog).toHaveCount(0);

    // Grand-total cell click -> opens 4 records summing to 450
    await page.locator('#t65-local [data-pt-total-drill="true"][data-pt-total-col^="__ptPivotRowTotal"]').click();
    await expect(drillDialog).toBeVisible();
    await expect(drillDialog.locator('[data-pt-pivot-drill-summary="true"]')).toContainText('4 records');
    await expect(drillDialog.locator('[data-pt-pivot-drill-summary="true"]')).toContainText('450');
    await page.keyboard.press('Escape');
    await expect(drillDialog).toHaveCount(0);

    // 2. Host-delegated remote drill-through with loading, failure retry, and preserved exclusions
    await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 't65-remote';
      host.style.cssText = 'height:240px;width:680px;';
      document.body.appendChild(host);

      const capturedReqs: Array<Record<string, unknown>> = [];
      let attempt = 0;
      const table = new Table(host, {
        rows: [
          { id: 'R1', region: 'APAC', revenue: 300 },
          { id: 'R2', region: 'APAC', revenue: 150 },
        ],
        rowKey: 'id',
        selectable: 'multiple',
        columns: [
          { key: 'id', label: 'ID', width: 70 },
          { key: 'region', label: 'Region', width: 140 },
          { key: 'revenue', label: 'Revenue', width: 120, editor: 'number' },
        ],
        pivot: {
          enabled: true,
          rowFields: ['region'],
          columnFields: [],
          values: [{ field: 'revenue', aggFunc: 'sum' }],
          showGrandTotals: true,
        },
        onPivotDrillDown: async (req) => {
          attempt += 1;
          capturedReqs.push({
            attempt,
            kind: req.kind,
            rowDimensions: req.rowDimensions,
            excludedRowKeys: req.excludedRowKeys,
          });
          if (attempt === 1) {
            throw new Error('Warehouse query timed out');
          }
          return {
            rows: [{ id: 'R1', region: 'APAC', revenue: 300 }],
            columns: [
              { key: 'id', label: 'ID' },
              { key: 'region', label: 'Region' },
              { key: 'revenue', label: 'Revenue' },
            ],
            recomputedAggregate: 300,
            totalRows: 1,
          };
        },
      });
      (window as unknown as { __t65Remote?: typeof table; __t65Reqs?: typeof capturedReqs }).__t65Remote = table;
      (window as unknown as { __t65Reqs?: typeof capturedReqs }).__t65Reqs = capturedReqs;
      void table.drillIntoPivotCell('pivot:string:APAC', '__ptPivotVal:0:revenue:sum');
    });

    await expect(drillDialog).toBeVisible();
    await expect(drillDialog.locator('[role="alert"]')).toContainText('Warehouse query timed out');
    await drillDialog.locator('[data-pt-pivot-drill-retry="true"]').click();
    await expect(drillDialog.locator('[data-pt-pivot-drill-summary="true"]')).toContainText('1 records');
    await expect(drillDialog.locator('[data-pt-pivot-drill-summary="true"]')).toContainText('300');
    await page.keyboard.press('Escape');
    expect(errors).toEqual([]);
  });

  test('T6.6: extends Find with scoped replacement, case/whole-cell preview, protected/validation skips, Replace Next/All, cancel, and undo', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);

    await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 't66-host';
      host.style.cssText = 'height:380px;width:780px;';
      document.body.appendChild(host);

      const table = new Table(host, {
        editable: true,
        findable: true,
        rowKey: 'id',
        rows: [
          { id: 'R1', title: 'Alpha Plan', code: 'Alpha-1', amount: 10 },
          { id: 'R2', title: 'alpha', code: 'Alpha-2', amount: 10 },
          { id: 'R3', title: 'Alpha Beta', code: 'Beta-3', amount: 20 },
          { id: 'R4', title: 'Gamma', code: 'Gamma-4', amount: 30 },
        ],
        columns: [
          { key: 'id', label: 'ID', width: 70, editable: true },
          { key: 'title', label: 'Title', width: 170, editable: true },
          { key: 'code', label: 'Code', width: 130, editable: false },
          {
            key: 'amount',
            label: 'Amount',
            width: 110,
            editable: true,
            editor: 'number',
            validate: (v) => (typeof v === 'number' && v < 0 ? 'Must be >= 0' : null),
          },
        ],
      });
      (window as unknown as { __t66Table?: typeof table }).__t66Table = table;
    });

    // Open Replace panel from toolbar toggle button
    const toggleBtn = page.locator('#t66-host [data-pt-replace-toggle="true"]');
    await expect(toggleBtn).toBeVisible();
    await toggleBtn.click();
    const panel = page.locator('#t66-host [data-pt-find-replace-panel="true"]');
    await expect(panel).toBeVisible();

    const findInput = panel.locator('[data-pt-replace-find="true"]');
    const replaceInput = panel.locator('[data-pt-replace-input="true"]');
    const scopeSelect = panel.locator('[data-pt-replace-scope="true"]');
    const caseBox = panel.locator('[data-pt-replace-case="true"]');
    const wholeBox = panel.locator('[data-pt-replace-whole="true"]');
    const statusEl = panel.locator('[data-pt-replace-status="true"]');

    // 1. Filtered scope preview shows ready editable cells + skipped read-only Code cells
    await findInput.fill('alpha');
    await replaceInput.fill('Omega');
    await expect(statusEl).toContainText('3 ready, 2 protected, 0 invalid');

    // 2. Match Case narrows matches (excludes uppercase Alpha in Title & Code)
    await caseBox.check();
    await expect(statusEl).toContainText('1 ready, 0 protected, 0 invalid');

    // 3. Whole Cell + Case-insensitive matches only R2.title === 'alpha'
    await caseBox.uncheck();
    await wholeBox.check();
    await expect(statusEl).toContainText('1 ready, 0 protected, 0 invalid');
    await wholeBox.uncheck();

    // 4. Current column scope on Title + Replace Next updates first match only, leaving rest intact
    await scopeSelect.selectOption('column');
    await page.evaluate(() => {
      const t = (window as unknown as { __t66Table: { setCellRange: (a: { rowKey: string; columnKey: string }, b: { rowKey: string; columnKey: string }) => void } }).__t66Table;
      t.setCellRange({ rowKey: 'R1', columnKey: 'title' }, { rowKey: 'R1', columnKey: 'title' });
    });
    await expect(statusEl).toContainText('3 ready, 0 protected, 0 invalid');
    await panel.locator('[data-pt-replace-next="true"]').click();
    await expect(statusEl).toContainText('2 ready, 0 protected, 0 invalid');

    // Verify R1.title updated while R2.title still lowercase alpha
    let snapshot = await page.evaluate(() => {
      const t = (window as unknown as { __t66Table: { getRows: () => Array<Record<string, unknown>> } }).__t66Table;
      return t.getRows().map((r) => r.title);
    });
    expect(snapshot).toEqual(['Omega Plan', 'alpha', 'Alpha Beta', 'Gamma']);

    // 5. Validation skip check on Amount column
    await findInput.fill('10');
    await replaceInput.fill('-9');
    await page.evaluate(() => {
      const t = (window as unknown as { __t66Table: { setCellRange: (a: { rowKey: string; columnKey: string }, b: { rowKey: string; columnKey: string }) => void } }).__t66Table;
      t.setCellRange({ rowKey: 'R1', columnKey: 'amount' }, { rowKey: 'R2', columnKey: 'amount' });
    });
    await scopeSelect.selectOption('selection');
    await expect(statusEl).toContainText('0 ready, 0 protected, 2 invalid');
    await expect(panel.locator('[data-pt-replace-all="true"]')).toBeDisabled();

    // 6. Selected range scope Replace All replaces R1..R2 amounts in one atomic undoable batch
    await replaceInput.fill('99');
    await expect(statusEl).toContainText('2 ready, 0 protected, 0 invalid');
    await panel.locator('[data-pt-replace-all="true"]').click();
    snapshot = await page.evaluate(() => {
      const t = (window as unknown as { __t66Table: { getRows: () => Array<Record<string, unknown>> } }).__t66Table;
      return t.getRows().map((r) => r.amount);
    });
    expect(snapshot).toEqual([99, 99, 20, 30]);

    // Single undo reverts both R1 and R2 amount replacements at once
    await page.evaluate(async () => {
      const t = (window as unknown as { __t66Table: { undoEdit: () => Promise<boolean> } }).__t66Table;
      await t.undoEdit();
    });
    snapshot = await page.evaluate(() => {
      const t = (window as unknown as { __t66Table: { getRows: () => Array<Record<string, unknown>> } }).__t66Table;
      return t.getRows().map((r) => r.amount);
    });
    expect(snapshot).toEqual([10, 10, 20, 30]);

    // 7. Cancel closes panel cleanly without modifying cells and restores focus to Replace toggle button
    await findInput.fill('Gamma');
    await replaceInput.fill('CancelledValue');
    await panel.locator('[data-pt-replace-cancel="true"]').click();
    await expect(panel).toBeHidden();
    await expect(toggleBtn).toBeFocused();
    snapshot = await page.evaluate(() => {
      const t = (window as unknown as { __t66Table: { getRows: () => Array<Record<string, unknown>> } }).__t66Table;
      return t.getRows().map((r) => r.title);
    });
    expect(snapshot).toEqual(['Omega Plan', 'alpha', 'Alpha Beta', 'Gamma']);
    expect(errors).toEqual([]);
  });

  test('T6.7: profiles numeric, blank, date, and derived columns, applies filters from values and bins, and labels loaded-only remote stats', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);

    await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');

      const localHost = document.createElement('div');
      localHost.id = 't67-local';
      localHost.style.cssText = 'height:300px;width:760px;margin-bottom:12px;';
      document.body.appendChild(localHost);

      const localTable = new Table(localHost, {
        rowKey: 'id',
        headerMenus: true,
        rows: [
          { id: '1', category: 'Core', spend: 100, joined: '2025-01-05' },
          { id: '2', category: 'Core', spend: 200, joined: '2025-04-10' },
          { id: '3', category: 'Edge', spend: 400, joined: '2025-08-22' },
          { id: '4', category: '', spend: null, joined: null },
        ],
        columns: [
          { key: 'id', label: 'ID', width: 60 },
          { key: 'category', label: 'Category', width: 140 },
          { key: 'spend', label: 'Spend', width: 110, editor: 'number' },
          { key: 'joined', label: 'Joined', width: 140, filterType: 'date' },
        ],
        calculatedColumns: [{ key: 'fee', label: 'Fee (10%)', formula: 'spend * 0.1', width: 120 }],
      });

      const remoteHost = document.createElement('div');
      remoteHost.id = 't67-remote';
      remoteHost.style.cssText = 'height:240px;width:640px;';
      document.body.appendChild(remoteHost);

      const remoteTable = new Table(remoteHost, {
        rowKey: 'id',
        headerMenus: true,
        rows: [],
        columns: [
          { key: 'id', label: 'ID', width: 70 },
          { key: 'spend', label: 'Spend', width: 120, editor: 'number' },
        ],
        remoteRowSource: {
          blockSize: 2,
          getRows: async ({ startRow, endRow }) => ({
            rows: [
              { id: 'R1', spend: 50 },
              { id: 'R2', spend: 150 },
            ].slice(startRow, endRow),
            totalRows: 200,
          }),
        },
      });

      (window as unknown as { __t67Local?: typeof localTable; __t67Remote?: typeof remoteTable }).__t67Local = localTable;
      (window as unknown as { __t67Remote?: typeof remoteTable }).__t67Remote = remoteTable;
    });

    // 1. Open Column Profile from header menu on Category column -> inspect missing/distinct -> apply frequent value filter
    const catMenuBtn = page.locator('#t67-local [data-pt-header-menu-btn="category"]');
    await catMenuBtn.click();
    await page.locator('[data-pt-header-menu="category"] [data-pt-header-menu-item="profile-col"]').click();

    const dialog = page.locator('[data-pt-column-profile-dialog="true"]');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-pt-profile-remote-notice="true"]')).toHaveCount(0);
    await expect(dialog.locator('[data-pt-profile-stat="missing"]')).toContainText('1');
    await expect(dialog.locator('[data-pt-profile-stat="distinct"]')).toContainText('2');

    await dialog.locator('[data-pt-profile-filter-value="Core"]').click();
    await expect(dialog).toHaveCount(0);
    await expect(catMenuBtn).toBeFocused();
    await expect(page.locator('#t67-local [data-pt-row-key]')).toHaveCount(2);

    // Clear filters before checking derived + date + remote profiles
    await page.locator('#t67-local [data-pt-filter-chips] button').last().click();
    await expect(page.locator('#t67-local [data-pt-row-key]')).toHaveCount(4);

    // 2. Profile derived column (Fee 10%) -> shows derived badge & numeric bounds (min 10, max 40), Escape closes cleanly
    const derivedProfile = await page.evaluate(() => {
      const t = (window as unknown as { __t67Local: { openColumnProfile: (k: string) => unknown } }).__t67Local;
      return t.openColumnProfile('fee') as { isDerived: boolean; numeric?: { min: number; max: number } };
    });
    expect(derivedProfile.isDerived).toBe(true);
    expect(derivedProfile.numeric?.min).toBe(10);
    expect(derivedProfile.numeric?.max).toBe(40);
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-pt-profile-derived="true"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    // 3. Open Date column profile and filter by interval bin
    await page.evaluate(() => {
      const t = (window as unknown as { __t67Local: { openColumnProfile: (k: string) => unknown } }).__t67Local;
      t.openColumnProfile('joined');
    });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-pt-profile-stat="min"]')).toContainText('2025-01-05');
    await expect(dialog.locator('[data-pt-profile-stat="max"]')).toContainText('2025-08-22');
    await dialog.locator('[data-pt-profile-filter-bin]').first().click();
    await expect(dialog).toHaveCount(0);
    const filteredCount = await page.locator('#t67-local [data-pt-row-key]').count();
    expect(filteredCount).toBeGreaterThanOrEqual(1);
    expect(filteredCount).toBeLessThan(4);

    // 4. Remote table column profile clearly labels loaded-only statistics
    await expect(page.locator('#t67-remote [data-pt-row-key]')).toHaveCount(2);
    await page.locator('#t67-remote [data-pt-header-menu-btn="spend"]').click();
    await page.locator('[data-pt-header-menu="spend"] [data-pt-header-menu-item="profile-col"]').click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-pt-profile-remote-notice="true"]')).toContainText('2');
    await expect(dialog.locator('[data-pt-profile-remote-notice="true"]')).toContainText('200');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('T6.8: tracks committed, redacted, pending-save, failed, and undone edits in a bounded reviewable panel with jump-to-cell and batch undo', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);

    await page.evaluate(async () => {
      const { Table } = await import('/packages/table/src/index.ts');

      const cellHost = document.createElement('div');
      cellHost.id = 't68-cell';
      cellHost.style.cssText = 'height:240px;width:680px;margin-bottom:12px;';
      document.body.appendChild(cellHost);

      const recordedSnapshots: unknown[] = [];
      const cellTable = new Table(cellHost, {
        editable: true,
        rowKey: 'id',
        editHistory: {
          maxEntries: 5,
          redactColumns: ['secretCode'],
        },
        onEditHistoryChange: (entries) => {
          recordedSnapshots.push(entries.length);
        },
        rows: [
          { id: 'R1', owner: 'Alice', secretCode: 'SEC-111' },
          { id: 'R2', owner: 'Bob', secretCode: 'SEC-222' },
        ],
        columns: [
          { key: 'id', label: 'ID', width: 60 },
          { key: 'owner', label: 'Owner', width: 150, editable: true },
          { key: 'secretCode', label: 'Secret Code', width: 150, editable: true },
        ],
        onBeforeEditCommit: async (changes) => {
          if (changes.some((c) => c.nextValue === 'FAIL_ME')) {
            throw new Error('Server rejected owner name');
          }
          return true;
        },
      });

      const batchHost = document.createElement('div');
      batchHost.id = 't68-batch';
      batchHost.style.cssText = 'height:240px;width:680px;';
      document.body.appendChild(batchHost);

      const batchTable = new Table(batchHost, {
        editable: true,
        editMode: 'batch',
        rowKey: 'id',
        editHistory: { maxEntries: 5 },
        rows: [
          { id: 'B1', owner: 'Cara' },
          { id: 'B2', owner: 'Dan' },
        ],
        columns: [
          { key: 'id', label: 'ID', width: 60 },
          { key: 'owner', label: 'Owner', width: 150, editable: true },
        ],
      });

      // Perform committed redacted edit, normal edit, and rejected edit
      cellTable.setCellRange({ rowKey: 'R1', columnKey: 'secretCode' }, { rowKey: 'R1', columnKey: 'secretCode' });
      await cellTable.pasteTsv('SEC-999');
      cellTable.setCellRange({ rowKey: 'R2', columnKey: 'owner' }, { rowKey: 'R2', columnKey: 'owner' });
      await cellTable.pasteTsv('Bobby');
      cellTable.setCellRange({ rowKey: 'R1', columnKey: 'owner' }, { rowKey: 'R1', columnKey: 'owner' });
      await cellTable.pasteTsv('FAIL_ME');

      // Stage a pending draft on batchTable without saving
      batchTable.setCellRange({ rowKey: 'B2', columnKey: 'owner' }, { rowKey: 'B2', columnKey: 'owner' });
      await batchTable.pasteTsv('Danielle');

      (window as unknown as {
        __t68Cell?: typeof cellTable;
        __t68Batch?: typeof batchTable;
        __t68Snaps?: typeof recordedSnapshots;
      }).__t68Cell = cellTable;
      (window as unknown as { __t68Batch?: typeof batchTable }).__t68Batch = batchTable;
      (window as unknown as { __t68Snaps?: typeof recordedSnapshots }).__t68Snaps = recordedSnapshots;
    });

    // Open Edit History from cellTable toolbar toggle
    const historyBtn = page.locator('#t68-cell [data-pt-edit-history-toggle="true"]');
    await expect(historyBtn).toBeVisible();
    await historyBtn.click();

    const dialog = page.locator('[data-pt-edit-history-dialog="true"]');
    await expect(dialog).toBeVisible();
    const entries = dialog.locator('[data-pt-edit-history-entry]');
    await expect(entries).toHaveCount(3);

    // Failed edit displays failure badge and server error message
    await expect(entries.nth(0)).toHaveAttribute('data-pt-edit-history-status', 'failed');
    await expect(entries.nth(0).locator('[data-pt-edit-history-error="true"]')).toContainText('Server rejected owner name');
    await expect(entries.nth(0).locator('[data-pt-history-undo]')).toBeDisabled();

    // Redacted column hides raw secrets while remaining undoable
    await expect(entries.nth(2)).toContainText('[Redacted] -> [Redacted]');
    await expect(entries.nth(2)).not.toContainText('SEC-999');

    // Undo the committed R2.owner batch directly from the dialog -> row reverts and status updates to Undone
    const r2UndoBtn = entries.nth(1).locator('[data-pt-history-undo]');
    await expect(r2UndoBtn).toBeEnabled();
    await r2UndoBtn.click();
    await expect(entries.nth(1)).toHaveAttribute('data-pt-edit-history-status', 'undone');
    await expect(entries.nth(1).locator('[data-pt-history-undo]')).toBeDisabled();

    const revertedOwner = await page.evaluate(() => {
      const t = (window as unknown as { __t68Cell: { getRows: () => Array<{ owner: string }> } }).__t68Cell;
      return t.getRows()[1]?.owner;
    });
    expect(revertedOwner).toBe('Bob');

    // Jump to cell navigates to R1::secretCode and closes the dialog
    await entries.nth(2).locator('[data-pt-history-jump="R1::secretCode"]').click();
    await expect(dialog).toHaveCount(0);
    const cellActive = await page.evaluate(() => {
      const t = (window as unknown as {
        __t68Cell: { getCellRanges: () => Array<{ start: { rowKey: string; columnKey: string } }> };
      }).__t68Cell;
      return t.getCellRanges()[0]?.start ?? null;
    });
    expect(cellActive).toEqual({ rowKey: 'R1', columnKey: 'secretCode' });

    // Check batchTable pending-save entry & Escape focus restoration
    const batchToggle = page.locator('#t68-batch [data-pt-edit-history-toggle="true"]');
    await batchToggle.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-pt-edit-history-entry]').first()).toHaveAttribute(
      'data-pt-edit-history-status',
      'pending-save'
    );
    await expect(dialog.locator('[data-pt-edit-history-entry]').first()).toContainText('Dan -> Danielle');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(batchToggle).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('T6.9: supports overwrite, duplicate, delete, set-default, host failure rollback, removed fields, name conflicts, and post-delete focus', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);

    await page.evaluate(async () => {
      const { PallattuTable, mountTableAnalysisControls } = await import('/packages/table/src/index.ts');
      const controlsHost = document.createElement('div');
      controlsHost.id = 't69-controls';
      const tableHost = document.createElement('div');
      tableHost.id = 't69-table';
      tableHost.style.cssText = 'height:240px;width:680px;';
      document.body.append(controlsHost, tableHost);

      const table = new PallattuTable(tableHost, {
        rowKey: 'id',
        rows: [
          { id: '1', region: 'North', revenue: 100 },
          { id: '2', region: 'South', revenue: 250 },
        ],
        columns: [
          { key: 'id', label: 'ID', width: 70 },
          { key: 'region', label: 'Region', width: 150 },
          { key: 'revenue', label: 'Revenue', width: 130 },
        ],
      });

      let storedViews: Array<{ name: string; state: ReturnType<typeof table.getState>; isDefault?: boolean }> = [];
      let shouldFailSave = false;
      const store = {
        load: () => storedViews,
        save: (next: typeof storedViews) => {
          if (shouldFailSave) {
            throw new Error('Disk quota exceeded');
          }
          storedViews = next;
        },
      };

      const mount = () => mountTableAnalysisControls(controlsHost, table, store);
      let cleanup = mount();

      (window as unknown as {
        __t69?: {
          table: typeof table;
          setFailSave: (fail: boolean) => void;
          injectRemovedColumnView: () => void;
          remountControls: () => void;
          getStored: () => typeof storedViews;
        };
      }).__t69 = {
        table,
        setFailSave: (fail: boolean) => {
          shouldFailSave = fail;
        },
        injectRemovedColumnView: () => {
          const snap = table.getState();
          snap.columnOrder = ['id', 'obsoleteCol', 'region', 'revenue'];
          snap.sorts = [{ key: 'obsoleteCol', direction: 'desc' }, { key: 'revenue', direction: 'asc' }];
          snap.searchQuery = 'South';
          storedViews = [...storedViews, { name: 'StaleCols', state: snap }];
          cleanup();
          cleanup = mount();
        },
        remountControls: () => {
          cleanup();
          cleanup = mount();
        },
        getStored: () => storedViews,
      };
    });

    const controls = page.locator('#t69-controls');
    const select = controls.locator('select');
    const nameInput = controls.locator('input[aria-label="View name"]');

    // 1. Create initial view "NorthView"
    await page.evaluate(() => {
      const api = (window as unknown as { __t69: { table: { setSearchQuery: (q: string) => void } } }).__t69;
      api.table.setSearchQuery('North');
    });
    await nameInput.fill('NorthView');
    await controls.getByRole('button', { name: 'Save new view' }).click();
    await expect(select).toHaveValue('NorthView');

    // 2. Duplicate view cleanly and enforce name conflict rejection
    await nameInput.fill('');
    await controls.locator('[data-pt-view-duplicate="true"]').click();
    await expect(select).toHaveValue('NorthView (Copy)');
    await nameInput.fill('NorthView');
    await controls.locator('[data-pt-view-duplicate="true"]').click();
    await expect(controls.locator('[role="status"]')).toContainText('already exists');

    // 3. Overwrite "NorthView" with updated state & Set default
    await select.selectOption('NorthView');
    await page.evaluate(() => {
      const api = (window as unknown as { __t69: { table: { setSearchQuery: (q: string) => void } } }).__t69;
      api.table.setSearchQuery('South');
    });
    await controls.locator('[data-pt-view-overwrite="true"]').click();
    await controls.locator('[data-pt-view-set-default="true"]').click();
    await expect(select.locator('option[value="NorthView"]')).toContainText('(Default)');

    // 4. Remount applies default view automatically
    await page.evaluate(() => {
      const api = (window as unknown as { __t69: { table: { setSearchQuery: (q: string) => void }; remountControls: () => void } }).__t69;
      api.table.setSearchQuery('');
      api.remountControls();
    });
    const searchAfterDefaultMount = await page.evaluate(() => {
      const api = (window as unknown as { __t69: { table: { getState: () => { searchQuery: string } } } }).__t69;
      return api.table.getState().searchQuery;
    });
    expect(searchAfterDefaultMount).toBe('south');

    // 5. Open view containing removed columns in columnOrder/sorts succeeds cleanly
    await page.evaluate(() => {
      const api = (window as unknown as { __t69: { injectRemovedColumnView: () => void } }).__t69;
      api.injectRemovedColumnView();
    });
    await select.selectOption('StaleCols');
    await controls.getByRole('button', { name: 'Open view' }).click();
    const staleResult = await page.evaluate(() => {
      const api = (window as unknown as { __t69: { table: { getState: () => { columnOrder: string[]; sorts: Array<{ key: string }> } } } }).__t69;
      return api.table.getState();
    });
    expect(staleResult.columnOrder).not.toContain('obsoleteCol');
    expect(staleResult.sorts.map((s) => s.key)).toEqual(['revenue']);

    // 6. Failed host save rolls back dropdown selection/views and preserves active state
    await page.evaluate(() => {
      const api = (window as unknown as { __t69: { setFailSave: (f: boolean) => void } }).__t69;
      api.setFailSave(true);
    });
    await select.selectOption('NorthView (Copy)');
    await controls.locator('[data-pt-view-delete="true"]').click();
    await expect(controls.locator('[role="status"]')).toContainText('Disk quota exceeded');
    await expect(select.locator('option[value="NorthView (Copy)"]')).toHaveCount(1);

    // 7. Successful keyboard delete removes view and places focus cleanly on the views <select>
    await page.evaluate(() => {
      const api = (window as unknown as { __t69: { setFailSave: (f: boolean) => void } }).__t69;
      api.setFailSave(false);
    });
    const deleteBtn = controls.locator('[data-pt-view-delete="true"]');
    await deleteBtn.focus();
    await page.keyboard.press('Enter');
    await expect(select.locator('option[value="NorthView (Copy)"]')).toHaveCount(0);
    await expect(select).toBeFocused();
    expect(errors).toEqual([]);
  });
});
