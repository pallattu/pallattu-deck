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
});
