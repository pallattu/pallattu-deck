import { expect, test } from '@playwright/test';

const DEV_BASE = 'http://127.0.0.1:4173';

test.describe('Table review P1 regressions', () => {
  test('TB01: preserves unfinished cell edit, caret, validation feedback, and custom editor lifecycle across scroll and resize', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb01-host';
      host.style.cssText = 'position:fixed;inset:0;width:680px;height:240px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      let customEditorDestroys = 0;
      const rows = Array.from({ length: 60 }, (_, idx) => ({
        id: `R-${idx + 1}`,
        label: `Item ${idx + 1}`,
        qty: idx === 0 ? 2 : (idx + 1) * 10,
        note: `Note ${idx + 1}`,
      }));

      const table = new PallattuTable(host, {
        rows,
        rowKey: 'id',
        editable: true,
        searchable: false,
        exportable: false,
        overscan: 2,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'label', label: 'Label', width: 150, editable: true },
          {
            key: 'qty',
            label: 'Qty',
            width: 120,
            editable: true,
            editor: 'number',
            validate: (v) => (typeof v === 'number' && v >= 0 ? null : 'Qty must be non-negative'),
          },
          {
            key: 'note',
            label: 'Note',
            width: 160,
            editable: true,
            editor: (ctx) => {
              const input = document.createElement('input');
              input.type = 'text';
              input.dataset.tb01Custom = 'true';
              input.value = String(ctx.value ?? '');
              input.addEventListener('keydown', (ev) => {
                ev.stopPropagation();
                if (ev.key === 'Enter') ctx.commit(input.value);
                else if (ev.key === 'Escape') ctx.cancel();
              });
              return {
                element: input,
                focus: () => input.focus(),
                getValue: () => input.value,
                destroy: () => {
                  customEditorDestroys += 1;
                },
              };
            },
          },
        ],
      });

      (window as unknown as Record<string, unknown>).__tb01 = {
        host,
        table,
        getCustomDestroys: () => customEditorDestroys,
      };
    });

    const host = page.locator('#tb01-host');
    const scroller = host.locator('.pt-table-scroller');

    // 1. Type invalid value '-5' in R-1 qty, press Enter to trigger validation feedback
    await host.locator('[data-pt-row-key="R-1"] [data-pt-col-key="qty"]').dblclick();
    const numInput = host.locator('[data-pt-row-key="R-1"] [data-pt-col-key="qty"] input[type="number"]');
    await numInput.fill('-5');
    await numInput.press('Enter');
    await expect(numInput).toHaveAttribute('aria-invalid', 'true');

    // Type '66' without committing, then scroll 40px (row still visible) and resize container
    await numInput.fill('66');
    await page.evaluate(() => {
      const api = (window as unknown as { __tb01: { host: HTMLElement } }).__tb01;
      const sc = api.host.querySelector('.pt-table-scroller') as HTMLElement;
      sc.scrollTop = 40;
      sc.dispatchEvent(new Event('scroll'));
      api.host.style.width = '640px';
    });
    await page.waitForTimeout(50);

    await expect(numInput).toHaveValue('66');
    // aria-invalid was cleared on input('66'); trigger invalid again to verify validation state survives scroll & resize
    await numInput.fill('-9');
    await numInput.press('Enter');
    await expect(numInput).toHaveAttribute('aria-invalid', 'true');

    await page.evaluate(() => {
      const api = (window as unknown as { __tb01: { host: HTMLElement; table: { resize: () => void } } }).__tb01;
      const sc = api.host.querySelector('.pt-table-scroller') as HTMLElement;
      sc.scrollTop = 48;
      sc.dispatchEvent(new Event('scroll'));
      api.table.resize();
    });
    await page.waitForTimeout(30);

    await expect(numInput).toHaveValue('-9');
    await expect(numInput).toHaveAttribute('aria-invalid', 'true');
    const scrollAfterStay = await scroller.evaluate((el) => el.scrollTop);
    expect(scrollAfterStay).toBe(48);

    // 2. Scroll far down so R-1 leaves the rendered virtualization window, then scroll back up
    await page.evaluate(() => {
      const api = (window as unknown as { __tb01: { host: HTMLElement } }).__tb01;
      const sc = api.host.querySelector('.pt-table-scroller') as HTMLElement;
      sc.scrollTop = 1200;
      sc.dispatchEvent(new Event('scroll'));
    });
    await page.waitForTimeout(30);
    await expect(host.locator('[data-pt-row-key="R-1"]')).toHaveCount(0);

    await page.evaluate(() => {
      const api = (window as unknown as { __tb01: { host: HTMLElement } }).__tb01;
      const sc = api.host.querySelector('.pt-table-scroller') as HTMLElement;
      sc.scrollTop = 0;
      sc.dispatchEvent(new Event('scroll'));
    });
    await page.waitForTimeout(30);

    const restoredNumInput = host.locator('[data-pt-row-key="R-1"] [data-pt-col-key="qty"] input[type="number"]');
    await expect(restoredNumInput).toHaveValue('-9');
    await expect(restoredNumInput).toHaveAttribute('aria-invalid', 'true');

    await restoredNumInput.fill('66');
    await restoredNumInput.press('Enter');
    await expect(host.locator('[data-pt-row-key="R-1"] [data-pt-col-key="qty"]')).toHaveText('66');

    // 3. Test text caret preservation on text column across scroll (inside and outside rendered window)
    await host.locator('[data-pt-row-key="R-1"] [data-pt-col-key="label"]').dblclick();
    const labelInput = host.locator('[data-pt-row-key="R-1"] [data-pt-col-key="label"] input[type="text"]');
    await labelInput.fill('AlphaBeta');
    await labelInput.evaluate((el: HTMLInputElement) => el.setSelectionRange(5, 5));

    await page.evaluate(() => {
      const api = (window as unknown as { __tb01: { host: HTMLElement } }).__tb01;
      const sc = api.host.querySelector('.pt-table-scroller') as HTMLElement;
      sc.scrollTop = 40;
      sc.dispatchEvent(new Event('scroll'));
    });
    await page.waitForTimeout(30);

    const caretState = await page.evaluate(() => {
      const el = document.querySelector('#tb01-host [data-pt-row-key="R-1"] [data-pt-col-key="label"] input[type="text"]') as HTMLInputElement;
      return {
        value: el.value,
        selectionStart: el.selectionStart,
        selectionEnd: el.selectionEnd,
        isFocused: document.activeElement === el,
      };
    });
    expect(caretState).toEqual({ value: 'AlphaBeta', selectionStart: 5, selectionEnd: 5, isFocused: true });

    await labelInput.press('Escape');
    await expect(host.locator('[data-pt-row-key="R-1"] [data-pt-col-key="label"]')).toHaveText('Item 1');

    // 4. Verify custom editor is not destroyed on scroll, and destroyed once on commit
    await host.locator('[data-pt-row-key="R-1"] [data-pt-col-key="note"]').dblclick();
    const customInput = host.locator('[data-pt-row-key="R-1"] [data-pt-col-key="note"] input[data-tb01-custom="true"]');
    await customInput.fill('Edited Note');
    await page.evaluate(() => {
      const api = (window as unknown as { __tb01: { host: HTMLElement } }).__tb01;
      const sc = api.host.querySelector('.pt-table-scroller') as HTMLElement;
      sc.scrollTop = 40;
      sc.dispatchEvent(new Event('scroll'));
    });
    await page.waitForTimeout(30);
    await expect(customInput).toHaveValue('Edited Note');
    const destroysBeforeCommit = await page.evaluate(() => (window as unknown as { __tb01: { getCustomDestroys: () => number } }).__tb01.getCustomDestroys());
    expect(destroysBeforeCommit).toBe(0);

    await customInput.press('Enter');
    await expect(host.locator('[data-pt-row-key="R-1"] [data-pt-col-key="note"]')).toHaveText('Edited Note');
    const destroysAfterCommit = await page.evaluate(() => (window as unknown as { __tb01: { getCustomDestroys: () => number } }).__tb01.getCustomDestroys());
    expect(destroysAfterCommit).toBe(1);

    expect(errors).toEqual([]);
  });

  test('TB02: batch mode paste and fill stage drafts with validation, support discard and partial save, and undo in one step', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb02-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const submittedBatches: Array<Array<{ rowKey: string; columnKey: string; draftValue: unknown }>> = [];
      let rejectR2 = true;
      let draftsChangeEvents = 0;

      const table = new PallattuTable(host, {
        rows: [
          { id: 'R1', q1: 10, q2: 20 },
          { id: 'R2', q1: 30, q2: 40 },
          { id: 'R3', q1: 50, q2: 60 },
        ],
        rowKey: 'id',
        editable: true,
        editMode: 'batch',
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 70, editable: false },
          {
            key: 'q1',
            label: 'Q1',
            width: 110,
            editable: true,
            editor: 'number',
            validate: (v) => (typeof v === 'number' && v < 0 ? 'Q1 must be >= 0' : null),
          },
          {
            key: 'q2',
            label: 'Q2',
            width: 110,
            editable: true,
            editor: 'number',
            validate: (v) => (typeof v === 'number' && v < 0 ? 'Q2 must be >= 0' : null),
          },
        ],
        onDraftsChange: () => {
          draftsChangeEvents += 1;
        },
        async onSaveDrafts(drafts) {
          submittedBatches.push(
            drafts.map((d) => ({ rowKey: d.rowKey, columnKey: d.columnKey, draftValue: d.draftValue }))
          );
          if (rejectR2) {
            return {
              acceptedRowKeys: ['R1'],
              rejectedRows: { R2: 'R2 host cap rejected' },
            };
          }
          return { acceptedRowKeys: drafts.map((d) => d.rowKey) };
        },
      });

      (window as unknown as Record<string, unknown>).__tb02 = {
        table,
        setRejectR2: (v: boolean) => {
          rejectR2 = v;
        },
        getSubmittedBatches: () => submittedBatches,
        getDraftsChangeEvents: () => draftsChangeEvents,
      };
    });

    const host = page.locator('#tb02-host');
    const draftBar = host.locator('[data-pt-draft-bar="true"]');
    const saveBtn = host.locator('[data-pt-draft-save="true"]');

    // 1. Paste 41 into R1::q1 -> stages draft without writing rows, then fillDown to R2::q1
    const res = await page.evaluate(async () => {
      const api = (window as unknown as {
        __tb02: {
          table: {
            setCellRange: (a: { rowKey: string; columnKey: string }, b: { rowKey: string; columnKey: string }) => void;
            pasteTsv: (t: string) => Promise<{ applied: number; rejected: string[] }>;
            fillDown: () => Promise<boolean>;
            getRows: () => Array<{ id: string; q1: number; q2: number }>;
            getDraftChanges: () => Array<{ rowKey: string; columnKey: string; draftValue: unknown; validationError: string | null }>;
            canUndoEdit: boolean;
          };
        };
      }).__tb02;

      api.table.setCellRange({ rowKey: 'R1', columnKey: 'q1' }, { rowKey: 'R1', columnKey: 'q1' });
      const pasteRes = await api.table.pasteTsv('41');
      const rowsAfterPaste = api.table.getRows().map((r) => r.q1);
      api.table.setCellRange({ rowKey: 'R1', columnKey: 'q1' }, { rowKey: 'R2', columnKey: 'q1' });
      const fillOk = await api.table.fillDown();
      const rowsAfterFill = api.table.getRows().map((r) => r.q1);
      return {
        pasteRes,
        rowsAfterPaste,
        fillOk,
        rowsAfterFill,
        drafts: api.table.getDraftChanges(),
        canUndoBeforeSave: api.table.canUndoEdit,
      };
    });

    expect(res.pasteRes).toEqual({ applied: 1, rejected: [] });
    expect(res.rowsAfterPaste).toEqual([10, 30, 50]);
    expect(res.fillOk).toBe(true);
    expect(res.rowsAfterFill).toEqual([10, 30, 50]);
    expect(res.canUndoBeforeSave).toBe(false);
    expect(res.drafts).toHaveLength(2);
    await expect(draftBar).toBeVisible();
    await expect(draftBar).toContainText('2 unsaved changes across 2 rows');

    // 2. Paste negative value via batch draft validation -> blocks Save, then Discard clears all
    await page.evaluate(async () => {
      const api = (window as unknown as {
        __tb02: {
          table: {
            setCellRange: (a: { rowKey: string; columnKey: string }, b: { rowKey: string; columnKey: string }) => void;
            pasteTsv: (t: string) => Promise<{ applied: number; rejected: string[] }>;
          };
        };
      }).__tb02;
      api.table.setCellRange({ rowKey: 'R2', columnKey: 'q1' }, { rowKey: 'R2', columnKey: 'q1' });
      await api.table.pasteTsv('-5');
    });
    await expect(saveBtn).toBeDisabled();
    await expect(host.locator('[data-pt-row-key="R2"] [data-pt-col-key="q1"]')).toHaveAttribute('data-pt-cell-error', 'true');

    await host.locator('[data-pt-draft-discard="true"]').click();
    await expect(draftBar).toBeHidden();

    // 3. Re-paste 41 + fillDown across R1..R2, save with partial rejection, retry R2, then single-step undo
    await page.evaluate(async () => {
      const api = (window as unknown as {
        __tb02: {
          table: {
            setCellRange: (a: { rowKey: string; columnKey: string }, b: { rowKey: string; columnKey: string }) => void;
            pasteTsv: (t: string) => Promise<{ applied: number; rejected: string[] }>;
            fillDown: () => Promise<boolean>;
            fillRight: () => Promise<boolean>;
          };
        };
      }).__tb02;
      api.table.setCellRange({ rowKey: 'R1', columnKey: 'q1' }, { rowKey: 'R1', columnKey: 'q1' });
      await api.table.pasteTsv('41');
      api.table.setCellRange({ rowKey: 'R1', columnKey: 'q1' }, { rowKey: 'R2', columnKey: 'q1' });
      await api.table.fillDown();
      api.table.setCellRange({ rowKey: 'R1', columnKey: 'q1' }, { rowKey: 'R1', columnKey: 'q2' });
      await api.table.fillRight();
    });

    await saveBtn.click();
    await expect(draftBar).toContainText('Saved 1 row · 1 failed');
    await expect(host.locator('[data-pt-row-key="R1"] [data-pt-col-key="q1"]')).toHaveText('41');
    await expect(host.locator('[data-pt-row-key="R1"] [data-pt-col-key="q2"]')).toHaveText('41');

    // Retry R2 after host accepts
    await page.evaluate(() => {
      (window as unknown as { __tb02: { setRejectR2: (v: boolean) => void } }).__tb02.setRejectR2(false);
    });
    await saveBtn.click();
    await expect(draftBar).toContainText('Saved 1 row');
    await expect(host.locator('[data-pt-row-key="R2"] [data-pt-col-key="q1"]')).toHaveText('41');

    // Single undo reverts R2 (most recent save batch), second undo reverts R1's 2-cell batch atomically
    const afterUndos = await page.evaluate(async () => {
      const api = (window as unknown as {
        __tb02: {
          table: {
            undoEdit: () => Promise<boolean>;
            getRows: () => Array<{ id: string; q1: number; q2: number }>;
          };
        };
      }).__tb02;
      await api.table.undoEdit();
      const afterFirstUndo = api.table.getRows().map((r) => ({ id: r.id, q1: r.q1, q2: r.q2 }));
      await api.table.undoEdit();
      const afterSecondUndo = api.table.getRows().map((r) => ({ id: r.id, q1: r.q1, q2: r.q2 }));
      return { afterFirstUndo, afterSecondUndo };
    });

    expect(afterUndos.afterFirstUndo).toEqual([
      { id: 'R1', q1: 41, q2: 41 },
      { id: 'R2', q1: 30, q2: 40 },
      { id: 'R3', q1: 50, q2: 60 },
    ]);
    expect(afterUndos.afterSecondUndo).toEqual([
      { id: 'R1', q1: 10, q2: 20 },
      { id: 'R2', q1: 30, q2: 40 },
      { id: 'R3', q1: 50, q2: 60 },
    ]);

    expect(errors).toEqual([]);
  });

  test('TB03: row edit mode routes paste, fill, and clear through onRowEditCommit with rejection, mixed results, and undo', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb03-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const hookCalls: Array<{ rowKey: string; q1: unknown }> = [];
      let rejectPolicy: 'all' | 'r2-only' = 'all';

      const table = new PallattuTable(host, {
        rows: [
          { id: 'R1', q1: 10 },
          { id: 'R2', q1: 20 },
          { id: 'R3', q1: 30 },
        ],
        rowKey: 'id',
        editable: true,
        editMode: 'row',
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'q1', label: 'Q1', width: 120, editable: true, editor: 'number' },
        ],
        onRowEditCommit: async (rowKey, _changes, nextRow) => {
          hookCalls.push({ rowKey, q1: nextRow.q1 });
          if (rejectPolicy === 'all') return false;
          if (rejectPolicy === 'r2-only' && rowKey === 'R2') return false;
          return true;
        },
      });

      (window as unknown as Record<string, unknown>).__tb03 = {
        table,
        setRejectPolicy: (p: 'all' | 'r2-only') => {
          rejectPolicy = p;
        },
        getHookCalls: () => hookCalls,
      };
    });

    const host = page.locator('#tb03-host');

    // 1. Return false from onRowEditCommit and paste 90 -> hook called, value NOT committed, banner shown
    const rejectedRes = await page.evaluate(async () => {
      const api = (window as unknown as {
        __tb03: {
          table: {
            setCellRange: (a: { rowKey: string; columnKey: string }, b: { rowKey: string; columnKey: string }) => void;
            pasteTsv: (t: string) => Promise<{ applied: number; rejected: string[] }>;
            getRows: () => Array<{ id: string; q1: number }>;
            canUndoEdit: boolean;
          };
          getHookCalls: () => Array<{ rowKey: string; q1: unknown }>;
        };
      }).__tb03;
      api.table.setCellRange({ rowKey: 'R1', columnKey: 'q1' }, { rowKey: 'R1', columnKey: 'q1' });
      const pasteRes = await api.table.pasteTsv('90');
      return {
        pasteRes,
        q1: api.table.getRows()[0]!.q1,
        hooks: api.getHookCalls(),
        canUndo: api.table.canUndoEdit,
      };
    });

    expect(rejectedRes.pasteRes.applied).toBe(0);
    expect(rejectedRes.pasteRes.rejected).toHaveLength(1);
    expect(rejectedRes.q1).toBe(10);
    expect(rejectedRes.hooks).toEqual([{ rowKey: 'R1', q1: 90 }]);
    expect(rejectedRes.canUndo).toBe(false);
    await expect(host.locator('.pt-table-edit-banner')).toBeVisible();

    // 2. Mixed results: paste 90\n95 across R1 and R2 when only R2 is rejected -> R1 commits, R2 stays 20, undo reverts only R1
    const mixedRes = await page.evaluate(async () => {
      const api = (window as unknown as {
        __tb03: {
          table: {
            setCellRange: (a: { rowKey: string; columnKey: string }, b: { rowKey: string; columnKey: string }) => void;
            pasteTsv: (t: string) => Promise<{ applied: number; rejected: string[] }>;
            fillDown: () => Promise<boolean>;
            undoEdit: () => Promise<boolean>;
            getRows: () => Array<{ id: string; q1: number }>;
          };
          setRejectPolicy: (p: 'all' | 'r2-only') => void;
        };
      }).__tb03;

      api.setRejectPolicy('r2-only');
      api.table.setCellRange({ rowKey: 'R1', columnKey: 'q1' }, { rowKey: 'R1', columnKey: 'q1' });
      const pasteRes = await api.table.pasteTsv('90\n95');
      const afterMixedPaste = api.table.getRows().map((r) => r.q1);

      api.table.setCellRange({ rowKey: 'R1', columnKey: 'q1' }, { rowKey: 'R3', columnKey: 'q1' });
      const fillOk = await api.table.fillDown();
      const afterMixedFill = api.table.getRows().map((r) => r.q1);

      await api.table.undoEdit();
      const afterUndoFill = api.table.getRows().map((r) => r.q1);
      await api.table.undoEdit();
      const afterUndoPaste = api.table.getRows().map((r) => r.q1);

      return { pasteRes, afterMixedPaste, fillOk, afterMixedFill, afterUndoFill, afterUndoPaste };
    });

    expect(mixedRes.pasteRes.applied).toBe(1);
    expect(mixedRes.pasteRes.rejected).toHaveLength(1);
    expect(mixedRes.afterMixedPaste).toEqual([90, 20, 30]);
    expect(mixedRes.fillOk).toBe(true);
    expect(mixedRes.afterMixedFill).toEqual([90, 20, 90]);
    expect(mixedRes.afterUndoFill).toEqual([90, 20, 30]);
    expect(mixedRes.afterUndoPaste).toEqual([10, 20, 30]);

    expect(errors).toEqual([]);
  });

  test('TB04: retains and rebases a newer draft entered in the same cell while a batch save is in flight', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb04-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      let resolveFirstSave!: () => void;
      const submittedBatches: Array<Array<{ rowKey: string; originalValue: unknown; draftValue: unknown }>> = [];
      let callCount = 0;

      const table = new PallattuTable(host, {
        rows: [{ id: 'R1', qty: 10 }],
        rowKey: 'id',
        editable: true,
        editMode: 'batch',
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'qty', label: 'Qty', width: 120, editable: true, editor: 'number' },
        ],
        onSaveDrafts: (drafts) => {
          callCount += 1;
          submittedBatches.push(
            drafts.map((d) => ({ rowKey: d.rowKey, originalValue: d.originalValue, draftValue: d.draftValue }))
          );
          if (callCount === 1) {
            return new Promise((res) => {
              resolveFirstSave = () => res({ acceptedRowKeys: ['R1'] });
            });
          }
          return { acceptedRowKeys: ['R1'] };
        },
      });

      (window as unknown as Record<string, unknown>).__tb04 = {
        table,
        resolveFirstSave: () => resolveFirstSave(),
        getSubmittedBatches: () => submittedBatches,
      };
    });

    const host = page.locator('#tb04-host');
    const draftBar = host.locator('[data-pt-draft-bar="true"]');
    const saveBtn = host.locator('[data-pt-draft-save="true"]');

    // 1. Edit R1::qty to 15 and submit
    await host.locator('[data-pt-row-key="R1"] [data-pt-col-key="qty"]').dblclick();
    let editor = host.locator('[role="grid"] input').first();
    await editor.fill('15');
    await editor.press('Enter');
    await saveBtn.click();

    // 2. While first save (15) is in flight, edit same cell to 25
    await host.locator('[data-pt-row-key="R1"] [data-pt-col-key="qty"]').dblclick();
    editor = host.locator('[role="grid"] input').first();
    await editor.fill('25');
    await editor.press('Enter');

    // 3. Accept 15 -> 25 must remain pending against accepted baseline 15
    const afterFirstSave = await page.evaluate(async () => {
      const api = (window as unknown as {
        __tb04: {
          table: {
            getRows: () => Array<{ id: string; qty: number }>;
            getDraftChanges: () => Array<{ rowKey: string; originalValue: unknown; draftValue: unknown }>;
            hasDraftChanges: () => boolean;
          };
          resolveFirstSave: () => void;
        };
      }).__tb04;
      api.resolveFirstSave();
      await new Promise((r) => setTimeout(r, 20));
      return {
        rowQty: api.table.getRows()[0]!.qty,
        drafts: api.table.getDraftChanges(),
        hasDrafts: api.table.hasDraftChanges(),
      };
    });

    expect(afterFirstSave.rowQty).toBe(15);
    expect(afterFirstSave.hasDrafts).toBe(true);
    expect(afterFirstSave.drafts).toEqual([
      { rowKey: 'R1', columnKey: 'qty', originalValue: 15, draftValue: 25, validationError: null, saveError: null },
    ]);
    await expect(host.locator('[data-pt-row-key="R1"] [data-pt-col-key="qty"]')).toHaveText('25');
    await expect(host.locator('[data-pt-row-key="R1"] [data-pt-col-key="qty"]')).toHaveAttribute('data-pt-cell-draft', 'true');
    await expect(draftBar).toContainText('1 unsaved change across 1 row');
    await expect(saveBtn).toBeEnabled();

    // 4. Second save submits 15 -> 25, then double undo goes 25 -> 15 -> 10
    await saveBtn.click();
    await expect(draftBar).toContainText('Saved 1 row');

    const finalState = await page.evaluate(async () => {
      const api = (window as unknown as {
        __tb04: {
          table: {
            getRows: () => Array<{ id: string; qty: number }>;
            undoEdit: () => Promise<boolean>;
          };
          getSubmittedBatches: () => Array<Array<{ rowKey: string; originalValue: unknown; draftValue: unknown }>>;
        };
      }).__tb04;
      const afterSecondSave = api.table.getRows()[0]!.qty;
      await api.table.undoEdit();
      const afterFirstUndo = api.table.getRows()[0]!.qty;
      await api.table.undoEdit();
      const afterSecondUndo = api.table.getRows()[0]!.qty;
      return {
        afterSecondSave,
        afterFirstUndo,
        afterSecondUndo,
        submittedBatches: api.getSubmittedBatches(),
      };
    });

    expect(finalState.afterSecondSave).toBe(25);
    expect(finalState.afterFirstUndo).toBe(15);
    expect(finalState.afterSecondUndo).toBe(10);
    expect(finalState.submittedBatches).toEqual([
      [{ rowKey: 'R1', originalValue: 10, draftValue: 15 }],
      [{ rowKey: 'R1', originalValue: 15, draftValue: 25 }],
    ]);

    expect(errors).toEqual([]);
  });

  test('TB05: ignores obsolete draft save rejections after setRows and destroy without corrupting new drafts or firing callbacks', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb05-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const rejectors: Array<(err: Error) => void> = [];
      let resolveSecondSave!: () => void;
      let draftsChangeCalls = 0;
      let saveCalls = 0;

      const table = new PallattuTable(host, {
        rows: [{ id: 'R1', qty: 10 }],
        rowKey: 'id',
        editable: true,
        editMode: 'batch',
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'qty', label: 'Qty', width: 120, editable: true, editor: 'number' },
        ],
        onDraftsChange: () => {
          draftsChangeCalls += 1;
        },
        onSaveDrafts: () => {
          saveCalls += 1;
          if (saveCalls === 1 || saveCalls === 3) {
            return new Promise((_, rej) => {
              rejectors.push(rej);
            });
          }
          return new Promise((res) => {
            resolveSecondSave = () => res({ acceptedRowKeys: ['R1'] });
          });
        },
      });

      // 1. Stage draft on initial dataset and start save #1 (deferred rejection)
      table.startCellEdit('R1', 'qty');
      const input1 = host.querySelector('input[type="number"]') as HTMLInputElement;
      input1.value = '15';
      input1.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      const save1Promise = table.saveDrafts();

      // 2. Replace dataset via setRows(), stage a new draft (520), and start save #2
      table.setRows([{ id: 'R1', qty: 500 }]);
      table.startCellEdit('R1', 'qty');
      const input2 = host.querySelector('input[type="number"]') as HTMLInputElement;
      input2.value = '520';
      input2.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      const callsBeforeStaleReject = draftsChangeCalls;

      // Reject save #1 while save #2 hasn't even run yet -> new draft must have saveError === null and no callback fired
      rejectors[0]!(new Error('Old dataset network timeout'));
      await save1Promise;
      await new Promise((r) => setTimeout(r, 15));

      const draftAfterStaleReject = table.getDraftChanges();
      const callsAfterStaleReject = draftsChangeCalls;
      const draftBarTextAfterStale = host.querySelector('[data-pt-draft-bar]')?.textContent ?? '';

      // Now start save #2 and verify it completes cleanly
      const save2Promise = table.saveDrafts();
      resolveSecondSave();
      await save2Promise;
      const qtyAfterSave2 = table.getRows()[0]!.qty;

      // 3. Start save #3, destroy table, then reject save #3 -> zero callbacks fired after destroy
      table.startCellEdit('R1', 'qty');
      const input3 = host.querySelector('input[type="number"]') as HTMLInputElement;
      input3.value = '999';
      input3.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      const save3Promise = table.saveDrafts();
      const callsBeforeDestroyReject = draftsChangeCalls;
      table.destroy();
      rejectors[1]!(new Error('Failure after destroy'));
      await save3Promise;
      await new Promise((r) => setTimeout(r, 15));
      const callsAfterDestroyReject = draftsChangeCalls;

      return {
        draftAfterStaleReject,
        callsBeforeStaleReject,
        callsAfterStaleReject,
        draftBarTextAfterStale,
        qtyAfterSave2,
        callsBeforeDestroyReject,
        callsAfterDestroyReject,
      };
    });

    expect(result.draftAfterStaleReject).toHaveLength(1);
    expect(result.draftAfterStaleReject[0]).toMatchObject({
      rowKey: 'R1',
      originalValue: 500,
      draftValue: 520,
      saveError: null,
    });
    expect(result.callsAfterStaleReject).toBe(result.callsBeforeStaleReject);
    expect(result.draftBarTextAfterStale).not.toContain('Old dataset network timeout');
    expect(result.qtyAfterSave2).toBe(520);
    expect(result.callsAfterDestroyReject).toBe(result.callsBeforeDestroyReject);
    expect(errors).toEqual([]);
  });

  test('TB06: isolates drafts on row replacement in both update() and setRows(), while preserving drafts on presentation-only update()', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb06-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const draftsEvents: number[] = [];
      const savedPayloads: unknown[] = [];

      const initialRows = [{ id: 'R1', val: 10 }];
      const baseOptions = {
        rows: initialRows,
        rowKey: 'id',
        editable: true,
        editMode: 'batch' as const,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'val', label: 'Val', width: 120, editable: true, editor: 'number' as const },
        ],
        onDraftsChange: (drafts: unknown[]) => {
          draftsEvents.push(drafts.length);
        },
        onSaveDrafts: (drafts: unknown[]) => {
          savedPayloads.push(drafts);
          return { acceptedRowKeys: [] };
        },
      };

      const table = new PallattuTable(host, baseOptions);
      (window as unknown as Record<string, unknown>).__tb06 = {
        table,
        baseOptions,
        initialRows,
        getDraftsEvents: () => draftsEvents,
        getSavedPayloads: () => savedPayloads,
      };
    });

    const host = page.locator('#tb06-host');
    const draftBar = host.locator('[data-pt-draft-bar="true"]');

    // 1. Stage 15 on R1
    await host.locator('[data-pt-row-key="R1"] [data-pt-col-key="val"]').dblclick();
    let editor = host.locator('[role="grid"] input').first();
    await editor.fill('15');
    await editor.press('Enter');
    await expect(draftBar).toBeVisible();
    await expect(host.locator('[data-pt-row-key="R1"] [data-pt-col-key="val"]')).toHaveText('15');

    // 2. Presentation-only update() (same rows ref, changed density) must preserve draft 15
    const afterPresUpdate = await page.evaluate(() => {
      const api = (window as unknown as {
        __tb06: {
          table: {
            update: (opts: Record<string, unknown>) => void;
            getDraftChanges: () => Array<{ draftValue: unknown }>;
          };
          baseOptions: Record<string, unknown>;
          initialRows: Array<{ id: string; val: number }>;
        };
      }).__tb06;
      api.table.update({ ...api.baseOptions, rows: api.initialRows, density: 'compact' });
      return api.table.getDraftChanges();
    });
    expect(afterPresUpdate).toHaveLength(1);
    expect(afterPresUpdate[0]!.draftValue).toBe(15);
    await expect(draftBar).toBeVisible();

    // 3. Replacement update() with a new row object keyed R1 at 500 must clear draft, emit onDraftsChange([]), and prevent saveDrafts() overwriting 500
    const afterUpdateReplace = await page.evaluate(async () => {
      const api = (window as unknown as {
        __tb06: {
          table: {
            update: (opts: Record<string, unknown>) => void;
            getDraftChanges: () => unknown[];
            saveDrafts: () => Promise<{ savedRowKeys: string[] }>;
            getRows: () => Array<{ id: string; val: number }>;
          };
          baseOptions: Record<string, unknown>;
          getDraftsEvents: () => number[];
          getSavedPayloads: () => unknown[];
        };
      }).__tb06;
      api.table.update({ ...api.baseOptions, rows: [{ id: 'R1', val: 500 }] });
      const saveRes = await api.table.saveDrafts();
      return {
        drafts: api.table.getDraftChanges(),
        rows: api.table.getRows(),
        saveRes,
        events: [...api.getDraftsEvents()],
        savedPayloads: api.getSavedPayloads().length,
      };
    });

    expect(afterUpdateReplace.drafts).toEqual([]);
    expect(afterUpdateReplace.rows).toEqual([{ id: 'R1', val: 500 }]);
    expect(afterUpdateReplace.saveRes.savedRowKeys).toEqual([]);
    expect(afterUpdateReplace.events).toEqual([1, 0]);
    expect(afterUpdateReplace.savedPayloads).toBe(0);
    await expect(draftBar).toBeHidden();
    await expect(host.locator('[data-pt-row-key="R1"] [data-pt-col-key="val"]')).toHaveText('500');

    // 4. Stage 515 then call setRows([{ id: 'R1', val: 600 }]) -> identical policy
    await host.locator('[data-pt-row-key="R1"] [data-pt-col-key="val"]').dblclick();
    editor = host.locator('[role="grid"] input').first();
    await editor.fill('515');
    await editor.press('Enter');
    await expect(draftBar).toBeVisible();

    const afterSetRows = await page.evaluate(async () => {
      const api = (window as unknown as {
        __tb06: {
          table: {
            setRows: (rows: Array<{ id: string; val: number }>) => void;
            getDraftChanges: () => unknown[];
            saveDrafts: () => Promise<{ savedRowKeys: string[] }>;
            getRows: () => Array<{ id: string; val: number }>;
          };
          getDraftsEvents: () => number[];
        };
      }).__tb06;
      api.table.setRows([{ id: 'R1', val: 600 }]);
      await api.table.saveDrafts();
      return {
        drafts: api.table.getDraftChanges(),
        rows: api.table.getRows(),
        events: [...api.getDraftsEvents()],
      };
    });

    expect(afterSetRows.drafts).toEqual([]);
    expect(afterSetRows.rows).toEqual([{ id: 'R1', val: 600 }]);
    expect(afterSetRows.events).toEqual([1, 0, 1, 0]);
    await expect(draftBar).toBeHidden();
    await expect(host.locator('[data-pt-row-key="R1"] [data-pt-col-key="val"]')).toHaveText('600');

    expect(errors).toEqual([]);
  });

  test('TB07: preserves unrelated drafts and validation errors during addRow and deleteRows', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb07-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const draftsEvents: number[] = [];

      const table = new PallattuTable(host, {
        rows: [
          { id: 'R1', val: 10 },
          { id: 'R2', val: 20 },
          { id: 'R3', val: 30 },
        ],
        rowKey: 'id',
        editable: true,
        editMode: 'batch',
        allowRowAdd: true,
        allowRowDelete: true,
        selectable: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          {
            key: 'val',
            label: 'Val',
            width: 120,
            editable: true,
            editor: 'number',
            validate: (v) => (typeof v === 'number' && v >= 0 ? null : 'Val must be >= 0'),
          },
        ],
        onDraftsChange: (drafts) => {
          draftsEvents.push(drafts.length);
        },
        onSaveDrafts: (drafts) => ({
          acceptedRowKeys: drafts.map((d) => d.rowKey),
        }),
      });

      (window as unknown as Record<string, unknown>).__tb07 = {
        table,
        getDraftsEvents: () => draftsEvents,
      };
    });

    const host = page.locator('#tb07-host');
    const draftBar = host.locator('[data-pt-draft-bar="true"]');
    const saveBtn = host.locator('[data-pt-draft-save="true"]');

    // 1. Stage valid draft on R1 (15) and invalid draft on R2 (-5)
    await host.locator('[data-pt-row-key="R1"] [data-pt-col-key="val"]').dblclick();
    let editor = host.locator('[role="grid"] input[type="number"]').first();
    await editor.fill('15');
    await editor.press('Enter');

    await host.locator('[data-pt-row-key="R2"] [data-pt-col-key="val"]').dblclick();
    editor = host.locator('[role="grid"] input[type="number"]').first();
    await editor.fill('-5');
    await editor.press('Enter');

    await expect(saveBtn).toBeDisabled();
    await expect(draftBar).toContainText('2 unsaved changes across 2 rows · 1 validation error');

    // 2. addRow({ id: 'R4', val: 40 }) must preserve both drafts and the validation error
    const afterAdd = await page.evaluate(async () => {
      const api = (window as unknown as {
        __tb07: {
          table: {
            addRow: (row?: Record<string, unknown>) => Promise<unknown>;
            getDraftChanges: () => Array<{ rowKey: string; draftValue: unknown; validationError: string | null }>;
          };
        };
      }).__tb07;
      await api.table.addRow({ id: 'R4', val: 40 });
      return api.table.getDraftChanges();
    });
    expect(afterAdd).toHaveLength(2);
    expect(afterAdd.find((d) => d.rowKey === 'R2')?.validationError).toBe('Val must be >= 0');
    await expect(saveBtn).toBeDisabled();
    await expect(host.locator('[data-pt-row-key="R1"] [data-pt-col-key="val"]')).toHaveText('15');

    // 3. Delete unrelated R3 -> both drafts survive
    const afterDeleteR3 = await page.evaluate(async () => {
      const api = (window as unknown as {
        __tb07: {
          table: {
            deleteRows: (keys?: string[]) => Promise<number>;
            getDraftChanges: () => Array<{ rowKey: string }>;
          };
        };
      }).__tb07;
      const count = await api.table.deleteRows(['R3']);
      return { count, drafts: api.table.getDraftChanges() };
    });
    expect(afterDeleteR3.count).toBe(1);
    expect(afterDeleteR3.drafts).toHaveLength(2);
    await expect(saveBtn).toBeDisabled();

    // 4. Delete R2 -> removes only R2's invalid draft, keeps R1's draft, re-enables Save, and saves R1
    const afterDeleteR2 = await page.evaluate(async () => {
      const api = (window as unknown as {
        __tb07: {
          table: {
            deleteRows: (keys?: string[]) => Promise<number>;
            getDraftChanges: () => Array<{ rowKey: string; draftValue: unknown }>;
          };
        };
      }).__tb07;
      const count = await api.table.deleteRows(['R2']);
      return { count, drafts: api.table.getDraftChanges() };
    });
    expect(afterDeleteR2.count).toBe(1);
    expect(afterDeleteR2.drafts).toEqual([
      { rowKey: 'R1', columnKey: 'val', originalValue: 10, draftValue: 15, validationError: null, saveError: null },
    ]);
    await expect(saveBtn).toBeEnabled();
    await saveBtn.click();
    await expect(draftBar).toContainText('Saved 1 row');

    expect(errors).toEqual([]);
  });

  test('TB08: scopes undo and redo to the active dataset across setRows, update, presentation updates, and row deletion', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb08-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const baseRows = [
        { id: 'R1', val: 10 },
        { id: 'R2', val: 20 },
      ];
      const baseOpts = {
        rows: baseRows,
        rowKey: 'id',
        editable: true,
        allowRowDelete: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'val', label: 'Val', width: 120, editable: true, editor: 'number' as const },
        ],
      };
      const table = new PallattuTable(host, baseOpts);

      const editCell = async (rowKey: string, nextVal: string) => {
        table.startCellEdit(rowKey, 'val');
        const input = host.querySelector('input[type="number"]') as HTMLInputElement;
        input.value = nextVal;
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        await new Promise((r) => setTimeout(r, 10));
      };

      // 1. Edit 10 -> 15, replace rows via setRows([{ id: 'R1', val: 500 }]) -> undo clears, 500 preserved
      await editCell('R1', '15');
      table.setRows([{ id: 'R1', val: 500 }]);
      const undoAfterSetRows = await table.undoEdit();
      const valAfterSetRows = table.getRows()[0]!.val;
      const canUndoAfterSetRows = table.canUndoEdit;

      // 2. Edit 500 -> 515, undo -> 500 (so redo has 515), replace via update({ rows: [{ id: 'R1', val: 700 }] }) -> redo clears
      await editCell('R1', '515');
      await table.undoEdit();
      table.update({ ...baseOpts, rows: [{ id: 'R1', val: 700 }] });
      const redoAfterUpdateReplace = await table.redoEdit();
      const valAfterUpdateReplace = table.getRows()[0]!.val;
      const canRedoAfterUpdateReplace = table.canRedoEdit;

      // 3. Presentation-only update() preserves undo stack
      await editCell('R1', '725');
      table.update({ ...baseOpts, rows: table.getRows(), density: 'compact' });
      const canUndoAfterPres = table.canUndoEdit;
      const undoAfterPres = await table.undoEdit();
      const valAfterPresUndo = table.getRows()[0]!.val;

      // 4. Edit R1 and R2, delete R1 -> R1 pruned from history, R2 undo still works
      table.setRows([
        { id: 'R1', val: 10 },
        { id: 'R2', val: 20 },
      ]);
      await editCell('R2', '25');
      await editCell('R1', '15');
      await table.deleteRows(['R1']);
      const undoRemaining = await table.undoEdit();
      const finalRows = table.getRows();

      return {
        undoAfterSetRows,
        valAfterSetRows,
        canUndoAfterSetRows,
        redoAfterUpdateReplace,
        valAfterUpdateReplace,
        canRedoAfterUpdateReplace,
        canUndoAfterPres,
        undoAfterPres,
        valAfterPresUndo,
        undoRemaining,
        finalRows,
      };
    });

    expect(result.undoAfterSetRows).toBe(false);
    expect(result.valAfterSetRows).toBe(500);
    expect(result.canUndoAfterSetRows).toBe(false);

    expect(result.redoAfterUpdateReplace).toBe(false);
    expect(result.valAfterUpdateReplace).toBe(700);
    expect(result.canRedoAfterUpdateReplace).toBe(false);

    expect(result.canUndoAfterPres).toBe(true);
    expect(result.undoAfterPres).toBe(true);
    expect(result.valAfterPresUndo).toBe(700);

    expect(result.undoRemaining).toBe(true);
    expect(result.finalRows).toEqual([{ id: 'R2', val: 20 }]);

    expect(errors).toEqual([]);
  });

  test('TB09: invalidates stale failed edit retries after setRows() or update() while keeping same-dataset retry functional', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb09-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      let rejectSave = true;
      const baseOpts = {
        rows: [{ id: 'R1', val: 10 }],
        rowKey: 'id',
        editable: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'val', label: 'Val', width: 120, editable: true, editor: 'number' as const },
        ],
        onBeforeEditCommit: async () => !rejectSave,
      };
      const table = new PallattuTable(host, baseOpts);

      (window as unknown as Record<string, unknown>).__tb09 = {
        table,
        baseOpts,
        setRejectSave: (v: boolean) => {
          rejectSave = v;
        },
      };
    });

    const host = page.locator('#tb09-host');
    const banner = host.locator('.pt-table-edit-banner');

    // 1. Reject 10 -> 15, then retry on the SAME dataset -> succeeds
    await host.locator('[data-pt-row-key="R1"] [data-pt-col-key="val"]').dblclick();
    let editor = host.locator('[role="grid"] input[type="number"]').first();
    await editor.fill('15');
    await editor.press('Enter');
    await expect(banner).toBeVisible();

    await page.evaluate(() => {
      (window as unknown as { __tb09: { setRejectSave: (v: boolean) => void } }).__tb09.setRejectSave(false);
    });
    const sameDatasetRetry = await page.evaluate(() =>
      (window as unknown as { __tb09: { table: { retryLastFailedEdit: () => Promise<boolean> } } }).__tb09.table.retryLastFailedEdit()
    );
    expect(sameDatasetRetry).toBe(true);
    await expect(banner).toBeHidden();
    await expect(host.locator('[data-pt-row-key="R1"] [data-pt-col-key="val"]')).toHaveText('15');

    // 2. Reject 15 -> 25, then replace via setRows([{ id: 'R1', val: 500 }]) -> banner hides, retry returns false, R1 stays 500
    await page.evaluate(() => {
      (window as unknown as { __tb09: { setRejectSave: (v: boolean) => void } }).__tb09.setRejectSave(true);
    });
    await host.locator('[data-pt-row-key="R1"] [data-pt-col-key="val"]').dblclick();
    editor = host.locator('[role="grid"] input[type="number"]').first();
    await editor.fill('25');
    await editor.press('Enter');
    await expect(banner).toBeVisible();

    const afterSetRows = await page.evaluate(async () => {
      const api = (window as unknown as {
        __tb09: {
          table: {
            setRows: (rows: Array<{ id: string; val: number }>) => void;
            retryLastFailedEdit: () => Promise<boolean>;
            getRows: () => Array<{ id: string; val: number }>;
          };
          setRejectSave: (v: boolean) => void;
        };
      }).__tb09;
      api.table.setRows([{ id: 'R1', val: 500 }]);
      api.setRejectSave(false);
      const retryOk = await api.table.retryLastFailedEdit();
      return { retryOk, rows: api.table.getRows() };
    });
    expect(afterSetRows.retryOk).toBe(false);
    expect(afterSetRows.rows).toEqual([{ id: 'R1', val: 500 }]);
    await expect(banner).toBeHidden();
    await expect(host.locator('[data-pt-row-key="R1"] [data-pt-col-key="val"]')).toHaveText('500');

    // 3. Reject 500 -> 525, then replace via update({ rows: [{ id: 'R1', val: 700 }] }) -> banner hides, retry returns false, R1 stays 700
    await page.evaluate(() => {
      (window as unknown as { __tb09: { setRejectSave: (v: boolean) => void } }).__tb09.setRejectSave(true);
    });
    await host.locator('[data-pt-row-key="R1"] [data-pt-col-key="val"]').dblclick();
    editor = host.locator('[role="grid"] input[type="number"]').first();
    await editor.fill('525');
    await editor.press('Enter');
    await expect(banner).toBeVisible();

    const afterUpdateReplace = await page.evaluate(async () => {
      const api = (window as unknown as {
        __tb09: {
          table: {
            update: (opts: Record<string, unknown>) => void;
            retryLastFailedEdit: () => Promise<boolean>;
            getRows: () => Array<{ id: string; val: number }>;
          };
          baseOpts: Record<string, unknown>;
          setRejectSave: (v: boolean) => void;
        };
      }).__tb09;
      api.table.update({ ...api.baseOpts, rows: [{ id: 'R1', val: 700 }] });
      api.setRejectSave(false);
      const retryOk = await api.table.retryLastFailedEdit();
      return { retryOk, rows: api.table.getRows() };
    });
    expect(afterUpdateReplace.retryOk).toBe(false);
    expect(afterUpdateReplace.rows).toEqual([{ id: 'R1', val: 700 }]);
    await expect(banner).toBeHidden();
    await expect(host.locator('[data-pt-row-key="R1"] [data-pt-col-key="val"]')).toHaveText('700');

    expect(errors).toEqual([]);
  });

  test('TB10: applies confirmed deletion to current rows preserving concurrent updates/inserts and cancels on replacement or destroy', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb10-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const resolvers: Array<(ok: boolean) => void> = [];
      let selectionCalls = 0;

      const table = new PallattuTable(host, {
        rows: [
          { id: 'A', val: 1 },
          { id: 'B', val: 2 },
        ],
        rowKey: 'id',
        editable: true,
        selectable: true,
        allowRowAdd: true,
        allowRowDelete: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'val', label: 'Val', width: 120, editable: true, editor: 'number' },
        ],
        onSelectionChange: () => {
          selectionCalls += 1;
        },
        onRowDelete: () =>
          new Promise<boolean>((res) => {
            resolvers.push(res);
          }),
      });

      // 1. Request deletion of A, then concurrently update B -> 22 and insert D while awaiting approval
      const delA = table.deleteRows(['A']);
      table.applyTransaction({
        update: [{ id: 'B', val: 22 }],
        add: [{ id: 'D', val: 4 }],
      });
      resolvers[0]!(true);
      const deletedCount1 = await delA;
      const rowsAfter1 = table.getRows().map((r) => ({ id: r.id, val: r.val }));

      // 2. Request deletion of B, replace dataset via setRows([{ id: 'B', val: 500 }]), then approve old deletion
      const delB = table.deleteRows(['B']);
      table.setRows([{ id: 'B', val: 500 }]);
      const callsBeforeStale = selectionCalls;
      resolvers[1]!(true);
      const deletedCount2 = await delB;
      const rowsAfter2 = table.getRows().map((r) => ({ id: r.id, val: r.val }));
      const callsAfterStale = selectionCalls;

      // 3. Request deletion of B, destroy table, then approve
      const delB2 = table.deleteRows(['B']);
      table.destroy();
      resolvers[2]!(true);
      const deletedCount3 = await delB2;
      const callsAfterDestroy = selectionCalls;

      return {
        deletedCount1,
        rowsAfter1,
        deletedCount2,
        rowsAfter2,
        callsBeforeStale,
        callsAfterStale,
        deletedCount3,
        callsAfterDestroy,
      };
    });

    expect(result.deletedCount1).toBe(1);
    expect(result.rowsAfter1).toEqual([
      { id: 'B', val: 22 },
      { id: 'D', val: 4 },
    ]);
    expect(result.deletedCount2).toBe(0);
    expect(result.rowsAfter2).toEqual([{ id: 'B', val: 500 }]);
    expect(result.callsAfterStale).toBe(result.callsBeforeStale);
    expect(result.deletedCount3).toBe(0);
    expect(result.callsAfterDestroy).toBe(result.callsBeforeStale);

    expect(errors).toEqual([]);
  });

  test('TB11: cancels obsolete row additions on dataset replacement or teardown without changing focus', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb11-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const resolvers: Array<(ok: boolean) => void> = [];
      const table = new PallattuTable(host, {
        rows: [{ id: 'A', val: 10 }],
        rowKey: 'id',
        editable: true,
        editMode: 'row',
        allowRowAdd: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'val', label: 'Val', width: 120, editable: true, editor: 'number' },
        ],
        onRowAdd: () =>
          new Promise<boolean>((res) => {
            resolvers.push(res);
          }),
      });

      // 1. Replace dataset while addRow awaits approval
      const add1 = table.addRow({ id: 'NEW1', val: 42 });
      table.setRows([{ id: 'R1', val: 500 }]);
      table.setFocusedRowKey('R1');
      table.setCellRange({ rowKey: 'R1', columnKey: 'val' }, { rowKey: 'R1', columnKey: 'val' });
      resolvers[0]!(true);
      const added1 = await add1;
      const rowsAfterReplace = table.getRows().map((r) => ({ id: r.id, val: r.val }));
      const focusAfterReplace = table.getFocusedRowKey();
      const rangeAfterReplace = table.getSelectedCellRange();
      const editingKeyAfterReplace = table.getEditingRowKey();

      // 2. Concurrent same-dataset transaction still allows approved add
      const add2 = table.addRow({ id: 'NEW2', val: 77 });
      table.applyTransaction({ update: [{ id: 'R1', val: 505 }] });
      resolvers[1]!(true);
      const added2 = await add2;
      const rowsAfterConcurrent = table.getRows().map((r) => ({ id: r.id, val: r.val }));
      table.cancelRowEdit();

      // 3. Destroy while addRow awaits approval
      const add3 = table.addRow({ id: 'NEW3', val: 99 });
      table.destroy();
      resolvers[2]!(true);
      const added3 = await add3;

      return {
        added1,
        rowsAfterReplace,
        focusAfterReplace,
        rangeAfterReplace,
        editingKeyAfterReplace,
        added2,
        rowsAfterConcurrent,
        added3,
      };
    });

    expect(result.added1).toBeNull();
    expect(result.rowsAfterReplace).toEqual([{ id: 'R1', val: 500 }]);
    expect(result.focusAfterReplace).toBe('R1');
    expect(result.rangeAfterReplace).toEqual([{ rowKey: 'R1', columnKey: 'val' }]);
    expect(result.editingKeyAfterReplace).toBeNull();
    expect(result.added2).toEqual({ id: 'NEW2', val: 77 });
    expect(result.rowsAfterConcurrent).toEqual([
      { id: 'R1', val: 505 },
      { id: 'NEW2', val: 77 },
    ]);
    expect(result.added3).toBeNull();
    expect(errors).toEqual([]);
  });

  test('TB12: binds row approval to its active edit session and ignores stale completions', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb12-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const resolvers: Array<(ok: boolean) => void> = [];
      const rejectors: Array<(err: Error) => void> = [];

      const table = new PallattuTable(host, {
        rows: [
          { id: 'A', val: 10 },
          { id: 'B', val: 20 },
        ],
        rowKey: 'id',
        editable: true,
        editMode: 'row',
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          {
            key: 'val',
            label: 'Val',
            width: 120,
            editable: true,
            editor: 'number',
            validate: (v) => (typeof v === 'number' && v < 0 ? 'Must be non-negative' : null),
          },
        ],
        onRowEditCommit: () =>
          new Promise<boolean>((res, rej) => {
            resolvers.push(res);
            rejectors.push(rej);
          }),
      });

      const setRowInput = (val: string) => {
        const input = host.querySelector<HTMLInputElement>('[data-pt-row-edit-field="val"]')!;
        input.focus();
        input.value = val;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return input;
      };

      // 1. Submit A=44, replace rows with A=500, resolve old commit -> A must stay 500, canUndoEdit=false
      table.startRowEdit('A', 'val');
      setRowInput('44');
      const commit1 = table.commitRowEdit();
      table.setRows([
        { id: 'A', val: 500 },
        { id: 'B', val: 20 },
      ]);
      resolvers[0]!(true);
      const ok1 = await commit1;
      const valAfterReplace = table.getRows().find((r) => r.id === 'A')?.val;
      const canUndoAfterReplace = table.canUndoEdit;

      // 2. Submit A=66, cancelRowEdit, reject old commit -> no error banner, A stays 500
      table.startRowEdit('A', 'val');
      setRowInput('66');
      const commit2 = table.commitRowEdit();
      table.cancelRowEdit();
      rejectors[1]!(new Error('Stale cancel rejection'));
      const ok2 = await commit2;
      const bannerElAfterCancel = host.querySelector('.pt-table-edit-banner') as HTMLElement | null;
      const bannerAfterCancel = bannerElAfterCancel ? getComputedStyle(bannerElAfterCancel).display : 'missing';
      const valAfterCancel = table.getRows().find((r) => r.id === 'A')?.val;

      // 3. Submit A=77, start new session on B with validation error & focus, reject old A commit -> B's error & focus stay intact
      table.startRowEdit('A', 'val');
      setRowInput('77');
      const commit3 = table.commitRowEdit();
      table.startRowEdit('B', 'val');
      setRowInput('-5');
      await table.commitRowEdit();
      const liveBInput = host.querySelector<HTMLInputElement>('[data-pt-row-edit-field="val"]')!;
      liveBInput.focus();
      rejectors[2]!(new Error('Stale A failure'));
      const ok3 = await commit3;
      const editingKeyDuringB = table.getEditingRowKey();
      const rowEditBarTextDuringB = host.querySelector('.pt-table-row-edit-bar')?.textContent ?? '';
      const bStillFocused = document.activeElement === liveBInput;
      const bannerElDuringB = host.querySelector('.pt-table-edit-banner') as HTMLElement | null;
      const bannerDuringB = bannerElDuringB ? getComputedStyle(bannerElDuringB).display : 'missing';

      // 4. Submit B=99, destroy table, resolve old commit -> returns false, no errors
      setRowInput('99');
      const commit4 = table.commitRowEdit();
      table.destroy();
      resolvers[3]!(true);
      const ok4 = await commit4;

      return {
        ok1,
        valAfterReplace,
        canUndoAfterReplace,
        ok2,
        bannerAfterCancel,
        valAfterCancel,
        ok3,
        editingKeyDuringB,
        rowEditBarTextDuringB,
        bStillFocused,
        bannerDuringB,
        ok4,
      };
    });

    expect(result.ok1).toBe(false);
    expect(result.valAfterReplace).toBe(500);
    expect(result.canUndoAfterReplace).toBe(false);
    expect(result.ok2).toBe(false);
    expect(result.bannerAfterCancel).toBe('none');
    expect(result.valAfterCancel).toBe(500);
    expect(result.ok3).toBe(false);
    expect(result.editingKeyDuringB).toBe('B');
    expect(result.rowEditBarTextDuringB).toContain('Must be non-negative');
    expect(result.bStillFocused).toBe(true);
    expect(result.bannerDuringB).toBe('none');
    expect(result.ok4).toBe(false);
    expect(errors).toEqual([]);
  });

  test('TB13: rolls back rejected edits across unrelated transactions and keeps approved undo isolated', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb13-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const resolvers: Array<(ok: boolean) => void> = [];
      let editEvents = 0;

      const table = new PallattuTable(host, {
        rows: [
          { id: 'A', val: 10 },
          { id: 'B', val: 20 },
        ],
        rowKey: 'id',
        editable: true,
        asyncTransactionWaitMs: 10,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'val', label: 'Val', width: 120, editable: true, editor: 'number' },
        ],
        onCellEdit: () => {
          editEvents += 1;
        },
        onBeforeEditCommit: () =>
          new Promise<boolean>((res) => {
            resolvers.push(res);
          }),
      });

      // 1. Change A (10 -> 19), run sync applyTransaction on B (20 -> 21), reject A
      const pRejectSync = table.commitCellChanges([
        { rowKey: 'A', columnKey: 'val', previousValue: 10, nextValue: 19, row: table.getRows()[0]! },
      ]);
      table.applyTransaction({ update: [{ id: 'B', val: 21 }] });
      resolvers[0]!(false);
      const ok1 = await pRejectSync;
      const rowsAfterReject1 = table.getRows().map((r) => ({ id: r.id, val: r.val }));
      const canUndo1 = table.canUndoEdit;

      // 2. Change A (10 -> 19), queue async transaction on B (21 -> 23) + flush, reject A
      const pRejectAsync = table.commitCellChanges([
        { rowKey: 'A', columnKey: 'val', previousValue: 10, nextValue: 19, row: table.getRows()[0]! },
      ]);
      const pAsyncTx = table.applyTransactionAsync({ update: [{ id: 'B', val: 23 }] });
      table.flushAsyncTransactions();
      await pAsyncTx;
      resolvers[1]!(false);
      const ok2 = await pRejectAsync;
      const rowsAfterReject2 = table.getRows().map((r) => ({ id: r.id, val: r.val }));
      const canUndo2 = table.canUndoEdit;

      // 3. Change A (10 -> 19), update B (23 -> 24), approve A -> undo restores A=10 and keeps B=24
      const pApprove = table.commitCellChanges([
        { rowKey: 'A', columnKey: 'val', previousValue: 10, nextValue: 19, row: table.getRows()[0]! },
      ]);
      table.applyTransaction({ update: [{ id: 'B', val: 24 }] });
      resolvers[2]!(true);
      const ok3 = await pApprove;
      const rowsAfterApprove = table.getRows().map((r) => ({ id: r.id, val: r.val }));
      const canUndo3 = table.canUndoEdit;
      // Approve the undo callback as well
      const pUndo = table.undoEdit();
      resolvers[3]!(true);
      await pUndo;
      const rowsAfterUndo = table.getRows().map((r) => ({ id: r.id, val: r.val }));

      table.destroy();
      return {
        ok1,
        rowsAfterReject1,
        canUndo1,
        ok2,
        rowsAfterReject2,
        canUndo2,
        ok3,
        rowsAfterApprove,
        canUndo3,
        rowsAfterUndo,
        editEvents,
      };
    });

    expect(result.ok1).toBe(false);
    expect(result.rowsAfterReject1).toEqual([
      { id: 'A', val: 10 },
      { id: 'B', val: 21 },
    ]);
    expect(result.canUndo1).toBe(false);
    expect(result.ok2).toBe(false);
    expect(result.rowsAfterReject2).toEqual([
      { id: 'A', val: 10 },
      { id: 'B', val: 23 },
    ]);
    expect(result.canUndo2).toBe(false);
    expect(result.ok3).toBe(true);
    expect(result.rowsAfterApprove).toEqual([
      { id: 'A', val: 19 },
      { id: 'B', val: 24 },
    ]);
    expect(result.canUndo3).toBe(true);
    expect(result.rowsAfterUndo).toEqual([
      { id: 'A', val: 10 },
      { id: 'B', val: 24 },
    ]);
    expect(result.editEvents).toBe(2);
    expect(errors).toEqual([]);
  });

  test('TB14: preserves transaction ordering across queued add, update, remove, re-add, and addIndex', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb14-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rows: [
          { id: 'A', val: 10 },
          { id: 'B', val: 20 },
        ],
        rowKey: 'id',
        enableCellChangeFlash: true,
        asyncTransactionWaitMs: 5000,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80 },
          { key: 'val', label: 'Val', width: 120 },
        ],
      });

      const p1 = table.applyTransactionAsync({ add: [{ id: 'X', val: 40 }] });
      const p2 = table.applyTransactionAsync({ update: [{ id: 'X', val: 42 }] });
      const p3 = table.applyTransactionAsync({ add: [{ id: 'Y', val: 1 }] });
      const p4 = table.applyTransactionAsync({ remove: ['Y'] });
      const p5 = table.applyTransactionAsync({ add: [{ id: 'Y', val: 2 }] });
      const p6 = table.applyTransactionAsync({ add: [{ id: 'P0', val: 0 }], addIndex: 0 });
      const p7 = table.applyTransactionAsync({ add: [{ id: 'P2', val: 2 }], addIndex: 2 });
      const p8 = table.applyTransactionAsync({ update: [{ id: 'A', val: 15 }] });
      const p9 = table.applyTransactionAsync({ update: [{ id: 'A', val: 30 }] });

      const flushed = table.flushAsyncTransactions()!;
      await Promise.all([p1, p2, p3, p4, p5, p6, p7, p8, p9]);
      const rows = table.getRows().map((r) => ({ id: r.id, val: r.val }));
      table.destroy();
      return { flushed, rows };
    });

    expect(result.rows.map((r) => r.id)).toEqual(['P0', 'A', 'P2', 'B', 'X', 'Y']);
    expect(result.rows.find((r) => r.id === 'X')?.val).toBe(42);
    expect(result.rows.find((r) => r.id === 'Y')?.val).toBe(2);
    expect(result.rows.find((r) => r.id === 'A')?.val).toBe(30);
    expect(result.flushed.add.find((r) => r.id === 'X')?.val).toBe(42);
    expect(result.flushed.update).toEqual([{ id: 'A', val: 30 }]);
    expect(result.flushed.changedCells).toEqual([{ rowKey: 'A', columnKey: 'val', direction: 'up' }]);
    expect(errors).toEqual([]);
  });

  test('TB15: retires queued async transactions and active flashes on dataset replacement', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb15-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rows: [{ id: 'A', val: 10 }],
        rowKey: 'id',
        enableCellChangeFlash: true,
        asyncTransactionWaitMs: 30,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80 },
          { key: 'val', label: 'Val', width: 120 },
        ],
      });

      // 1. Trigger a flash, enqueue async tx -> 77, replace rows with 500 via setRows, manual flush -> empty
      table.flashCells([{ rowKey: 'A', columnKey: 'val', direction: 'up' }], 2000);
      const flashCountBefore = host.querySelectorAll('[data-pt-cell-flash]').length;
      const p1 = table.applyTransactionAsync({ update: [{ id: 'A', val: 77 }] });
      table.setRows([{ id: 'A', val: 500 }]);
      const manualFlush = table.flushAsyncTransactions();
      const res1 = await p1;
      const valAfterSetRows = table.getRows()[0]?.val;
      const flashCountAfterSetRows = host.querySelectorAll('[data-pt-cell-flash]').length;

      // 2. Enqueue async tx -> 88, call update({ rows: [{ id: 'A', val: 600 }] }), wait past asyncTransactionWaitMs
      const p2 = table.applyTransactionAsync({ update: [{ id: 'A', val: 88 }] });
      table.update({
        rows: [{ id: 'A', val: 600 }],
        columns: [
          { key: 'id', label: 'ID', width: 80 },
          { key: 'val', label: 'Val', width: 120 },
        ],
      });
      await new Promise((r) => setTimeout(r, 60));
      const res2 = await p2;
      const valAfterTimer = table.getRows()[0]?.val;

      table.destroy();
      return {
        manualFlush,
        res1,
        valAfterSetRows,
        flashCountBefore,
        flashCountAfterSetRows,
        res2,
        valAfterTimer,
      };
    });

    expect(result.manualFlush).toBeNull();
    expect(result.res1).toEqual({ add: [], update: [], remove: [], changedCells: [] });
    expect(result.valAfterSetRows).toBe(500);
    expect(result.flashCountBefore).toBe(1);
    expect(result.flashCountAfterSetRows).toBe(0);
    expect(result.res2).toEqual({ add: [], update: [], remove: [], changedCells: [] });
    expect(result.valAfterTimer).toBe(600);
    expect(errors).toEqual([]);
  });

  test('TB16: restores derived valueGetter values across undo, redo, rejection rollback, and retry', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb16-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      let allowCommit = true;
      const table = new PallattuTable(host, {
        rows: [{ id: 'A', raw: 10 }],
        rowKey: 'id',
        editable: true,
        searchable: false,
        exportable: false,
        onBeforeEditCommit: async () => allowCommit,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          {
            key: 'doubled',
            label: 'Doubled',
            width: 120,
            editable: true,
            editor: 'number',
            valueGetter: (r) => Number(r.raw) * 2,
            valueSetter: (r, v) => ({ ...r, raw: Number(v) / 2 }),
          },
        ],
      });

      const cellText = () =>
        host.querySelector('[data-pt-row-key="A"] [data-pt-col-key="doubled"]')?.textContent?.trim() ?? '';

      table.setCellRange({ rowKey: 'A', columnKey: 'doubled' }, { rowKey: 'A', columnKey: 'doubled' });

      // 1. Paste 50 -> raw 25, display '50', undo -> raw 10, display '20', redo -> raw 25, display '50'
      await table.pasteTsv('50');
      const rawAfterPaste = table.getRows()[0]?.raw;
      const textAfterPaste = cellText();
      await table.undoEdit();
      const rawAfterUndo = table.getRows()[0]?.raw;
      const textAfterUndo = cellText();
      await table.redoEdit();
      const rawAfterRedo = table.getRows()[0]?.raw;
      const textAfterRedo = cellText();
      await table.undoEdit();

      // 2. Reject paste -> raw stays 10, display '20'; retry once host approves -> raw 25 -> undo -> raw 10
      allowCommit = false;
      const rejectOk = await table.pasteTsv('50');
      const rawAfterReject = table.getRows()[0]?.raw;
      const textAfterReject = cellText();
      allowCommit = true;
      const retryOk = await table.retryLastFailedEdit();
      const rawAfterRetry = table.getRows()[0]?.raw;
      const textAfterRetry = cellText();
      await table.undoEdit();
      const rawAfterRetryUndo = table.getRows()[0]?.raw;
      const textAfterRetryUndo = cellText();

      table.destroy();
      return {
        rawAfterPaste,
        textAfterPaste,
        rawAfterUndo,
        textAfterUndo,
        rawAfterRedo,
        textAfterRedo,
        appliedOnReject: rejectOk.applied,
        rawAfterReject,
        textAfterReject,
        retryOk,
        rawAfterRetry,
        textAfterRetry,
        rawAfterRetryUndo,
        textAfterRetryUndo,
      };
    });

    expect(result.rawAfterPaste).toBe(25);
    expect(result.textAfterPaste).toBe('50');
    expect(result.rawAfterUndo).toBe(10);
    expect(result.textAfterUndo).toBe('20');
    expect(result.rawAfterRedo).toBe(25);
    expect(result.textAfterRedo).toBe('50');
    expect(result.appliedOnReject).toBe(0);
    expect(result.rawAfterReject).toBe(10);
    expect(result.textAfterReject).toBe('20');
    expect(result.retryOk).toBe(true);
    expect(result.rawAfterRetry).toBe(25);
    expect(result.textAfterRetry).toBe('50');
    expect(result.rawAfterRetryUndo).toBe(10);
    expect(result.textAfterRetryUndo).toBe('20');
    expect(errors).toEqual([]);
  });

  test('TB17: honors valueGetter and valueSetter when saving drafts without writing stray properties', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb17-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rows: [{ id: 'A', raw: 10 }],
        rowKey: 'id',
        editable: true,
        editMode: 'batch',
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          {
            key: 'doubled',
            label: 'Doubled',
            width: 120,
            editable: true,
            editor: 'number',
            valueGetter: (r) => Number(r.raw) * 2,
            valueSetter: (r, v) => ({ ...r, raw: Number(v) / 2 }),
          },
        ],
      });

      const cellText = () =>
        host.querySelector('[data-pt-row-key="A"] [data-pt-col-key="doubled"]')?.textContent?.trim() ?? '';

      table.setCellRange({ rowKey: 'A', columnKey: 'doubled' }, { rowKey: 'A', columnKey: 'doubled' });
      await table.pasteTsv('50');
      const draftOriginal = table.getDraftChanges()[0]?.originalValue;
      const saveResult = await table.saveDrafts();
      const rowAfterSave = table.getRows()[0]!;
      const hasStrayProp = Object.prototype.hasOwnProperty.call(rowAfterSave, 'doubled');
      const textAfterSave = cellText();

      await table.undoEdit();
      const rawAfterUndo = table.getRows()[0]?.raw;
      const textAfterUndo = cellText();

      await table.redoEdit();
      const rawAfterRedo = table.getRows()[0]?.raw;
      const textAfterRedo = cellText();

      table.destroy();
      return {
        draftOriginal,
        savedRowKeys: saveResult.savedRowKeys,
        rawAfterSave: rowAfterSave.raw,
        hasStrayProp,
        textAfterSave,
        rawAfterUndo,
        textAfterUndo,
        rawAfterRedo,
        textAfterRedo,
      };
    });

    expect(result.draftOriginal).toBe(20);
    expect(result.savedRowKeys).toEqual(['A']);
    expect(result.rawAfterSave).toBe(25);
    expect(result.hasStrayProp).toBe(false);
    expect(result.textAfterSave).toBe('50');
    expect(result.rawAfterUndo).toBe(10);
    expect(result.textAfterUndo).toBe('20');
    expect(result.rawAfterRedo).toBe(25);
    expect(result.textAfterRedo).toBe('50');
    expect(errors).toEqual([]);
  });

  test('TB18: applies replacement rows returned by valueSetter with mutateRows true and false across commit and undo', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb18-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const sharedRows = [{ id: 'A', val: 10 }];
      const table = new PallattuTable(host, {
        rows: sharedRows,
        rowKey: 'id',
        editable: true,
        mutateRows: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          {
            key: 'val',
            label: 'Val',
            width: 120,
            editable: true,
            editor: 'number',
            valueSetter: (r, next) => ({ ...r, val: next }),
          },
        ],
      });

      const cellText = () =>
        host.querySelector('[data-pt-row-key="A"] [data-pt-col-key="val"]')?.textContent?.trim() ?? '';

      table.setCellRange({ rowKey: 'A', columnKey: 'val' }, { rowKey: 'A', columnKey: 'val' });
      const pasteRes = await table.pasteTsv('42');
      const valAfterPaste = table.getRows()[0]?.val;
      const callerValAfterPaste = sharedRows[0]?.val;
      const textAfterPaste = cellText();

      await table.undoEdit();
      const valAfterUndo = table.getRows()[0]?.val;
      const textAfterUndo = cellText();

      table.destroy();
      return {
        applied: pasteRes.applied,
        valAfterPaste,
        callerValAfterPaste,
        textAfterPaste,
        valAfterUndo,
        textAfterUndo,
      };
    });

    expect(result.applied).toBe(1);
    expect(result.valAfterPaste).toBe(42);
    expect(result.callerValAfterPaste).toBe(42);
    expect(result.textAfterPaste).toBe('42');
    expect(result.valAfterUndo).toBe(10);
    expect(result.textAfterUndo).toBe('10');
    expect(errors).toEqual([]);
  });

  test('TB19: protects record identity across direct commits, function rowKey edits, batch drafts, selection, and undo', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb19-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const editErrors: string[] = [];
      let beforeCommitCalls = 0;

      // 1. Default string rowKey with column editable: true
      const table = new PallattuTable(host, {
        rows: [
          { id: 'A', val: 10 },
          { id: 'B', val: 20 },
        ],
        rowKey: 'id',
        editable: true,
        selectable: true,
        searchable: false,
        exportable: false,
        onBeforeEditCommit: () => {
          beforeCommitCalls += 1;
          return true;
        },
        onEditError: (err) => {
          editErrors.push(err.message);
        },
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: true },
          { key: 'val', label: 'Val', width: 120, editable: true, editor: 'number' },
        ],
      });

      table.setSelectedRowKeys(['A']);
      const startedIdEdit = table.startCellEdit('A', 'id');
      const commitRenameOk = await table.commitCellChanges([
        { rowKey: 'A', columnKey: 'id', previousValue: 'A', nextValue: 'A2', row: table.getRows()[0]! },
      ]);
      const commitDupOk = await table.commitCellChanges([
        { rowKey: 'A', columnKey: 'id', previousValue: 'A', nextValue: 'B', row: table.getRows()[0]! },
      ]);
      const idsAfterStrReject = table.getRows().map((r) => r.id);
      const selectedAfterStrReject = table.getSelectedRowKeys();
      const canUndoAfterStrReject = table.canUndoEdit;
      const bannerText1 = host.querySelector('.pt-table-edit-banner')?.textContent ?? '';
      table.destroy();

      // 2. Function rowKey + non-key edit + undo
      const host2 = document.createElement('div');
      host2.id = 'tb19-host-fn';
      host2.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host2);
      const table2 = new PallattuTable(host2, {
        rows: [
          { code: 'A', val: 10 },
          { code: 'B', val: 20 },
        ],
        rowKey: (r) => String(r.code),
        editable: true,
        selectable: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'code', label: 'Code', width: 80, editable: true },
          { key: 'val', label: 'Val', width: 120, editable: true, editor: 'number' },
        ],
      });
      table2.setSelectedRowKeys(['A']);
      await table2.commitCellChanges([
        { rowKey: 'A', columnKey: 'val', previousValue: 10, nextValue: 55, row: table2.getRows()[0]! },
      ]);
      const fnRejectZ = await table2.commitCellChanges([
        { rowKey: 'A', columnKey: 'code', previousValue: 'A', nextValue: 'Z', row: table2.getRows()[0]! },
      ]);
      const fnRejectB = await table2.commitCellChanges([
        { rowKey: 'A', columnKey: 'code', previousValue: 'A', nextValue: 'B', row: table2.getRows()[0]! },
      ]);
      const codesAfterFnReject = table2.getRows().map((r) => r.code);
      const selectedAfterFnReject = table2.getSelectedRowKeys();
      await table2.undoEdit();
      const valAfterFnUndo = table2.getRows()[0]?.val;
      table2.destroy();

      // 3. Batch mode with function rowKey
      const host3 = document.createElement('div');
      host3.id = 'tb19-host-batch';
      host3.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host3);
      const table3 = new PallattuTable(host3, {
        rows: [{ code: 'A', val: 10 }],
        rowKey: (r) => String(r.code),
        editable: true,
        editMode: 'batch',
        searchable: false,
        exportable: false,
        columns: [
          { key: 'code', label: 'Code', width: 80, editable: true },
          { key: 'val', label: 'Val', width: 120, editable: true, editor: 'number' },
        ],
      });
      table3.setCellRange({ rowKey: 'A', columnKey: 'code' }, { rowKey: 'A', columnKey: 'code' });
      await table3.pasteTsv('Z');
      const drafts = table3.getDraftChanges();
      const batchSave = await table3.saveDrafts();
      const codeAfterBatch = table3.getRows()[0]?.code;
      table3.destroy();

      return {
        startedIdEdit,
        commitRenameOk,
        commitDupOk,
        beforeCommitCalls,
        editErrors,
        idsAfterStrReject,
        selectedAfterStrReject,
        canUndoAfterStrReject,
        bannerText1,
        fnRejectZ,
        fnRejectB,
        codesAfterFnReject,
        selectedAfterFnReject,
        valAfterFnUndo,
        draftValidationError: drafts[0]?.validationError ?? null,
        batchValidationErrors: batchSave.validationErrors,
        codeAfterBatch,
      };
    });

    expect(result.startedIdEdit).toBe(false);
    expect(result.commitRenameOk).toBe(false);
    expect(result.commitDupOk).toBe(false);
    expect(result.beforeCommitCalls).toBe(0);
    expect(result.editErrors).toHaveLength(2);
    expect(result.idsAfterStrReject).toEqual(['A', 'B']);
    expect(result.selectedAfterStrReject).toEqual(['A']);
    expect(result.canUndoAfterStrReject).toBe(false);
    expect(result.bannerText1).toContain('A');
    expect(result.fnRejectZ).toBe(false);
    expect(result.fnRejectB).toBe(false);
    expect(result.codesAfterFnReject).toEqual(['A', 'B']);
    expect(result.selectedAfterFnReject).toEqual(['A']);
    expect(result.valAfterFnUndo).toBe(10);
    expect(result.draftValidationError).toContain('A');
    expect(result.batchValidationErrors).toBeGreaterThan(0);
    expect(result.codeAfterBatch).toBe('A');
    expect(errors).toEqual([]);
  });

  test('TB20: rejects duplicate keys before local insertion across addRow, custom rowKey, and transactions', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb20-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rows: [
          { id: 'A', val: 10 },
          { id: 'B', val: 20 },
        ],
        rowKey: 'id',
        editable: true,
        allowRowAdd: true,
        asyncTransactionWaitMs: 200,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'val', label: 'Val', width: 120, editable: true, editor: 'number' },
        ],
      });

      // Record an edit on A first to confirm undo history stays intact across rejected insertions
      await table.commitCellChanges([
        { rowKey: 'A', columnKey: 'val', previousValue: 10, nextValue: 15, row: table.getRows()[0]! },
      ]);
      const addDupResult = await table.addRow({ id: 'A', val: 99 });
      const bannerAfterAddDup = host.querySelector('.pt-table-edit-banner')?.textContent ?? '';
      const lenAfterAddDup = table.getRows().length;

      let syncTxError = '';
      try {
        table.applyTransaction({ add: [{ id: 'A', val: 99 }] });
      } catch (err) {
        syncTxError = err instanceof Error ? err.message : String(err);
      }

      let intraBatchError = '';
      try {
        table.applyTransaction({ add: [{ id: 'Z', val: 1 }, { id: 'Z', val: 2 }] });
      } catch (err) {
        intraBatchError = err instanceof Error ? err.message : String(err);
      }

      let asyncTxError = '';
      const asyncPromise = table.applyTransactionAsync({ add: [{ id: 'B', val: 88 }] });
      table.flushAsyncTransactions();
      try {
        await asyncPromise;
      } catch (err) {
        asyncTxError = err instanceof Error ? err.message : String(err);
      }

      // Edit A again and verify only the single A record exists and undo history works
      await table.commitCellChanges([
        { rowKey: 'A', columnKey: 'val', previousValue: 15, nextValue: 25, row: table.getRows()[0]! },
      ]);
      const canUndoBefore = table.canUndoEdit;
      await table.undoEdit();
      const valAfterUndo = table.getRows()[0]?.val;
      const rowsAfterAll = table.getRows().map((r) => ({ id: r.id, val: r.val }));
      table.destroy();

      // Custom function rowKey addRow check
      const hostFn = document.createElement('div');
      hostFn.id = 'tb20-host-fn';
      hostFn.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(hostFn);
      const tableFn = new PallattuTable(hostFn, {
        rows: [{ code: 'X', val: 1 }],
        rowKey: (r) => String(r.code),
        allowRowAdd: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'code', label: 'Code', width: 80 },
          { key: 'val', label: 'Val', width: 120 },
        ],
      });
      const fnDupAdd = await tableFn.addRow({ code: 'X', val: 99 });
      const fnBanner = hostFn.querySelector('.pt-table-edit-banner')?.textContent ?? '';
      const fnLen = tableFn.getRows().length;
      tableFn.destroy();

      return {
        addDupResult,
        bannerAfterAddDup,
        lenAfterAddDup,
        syncTxError,
        intraBatchError,
        asyncTxError,
        canUndoBefore,
        valAfterUndo,
        rowsAfterAll,
        fnDupAdd,
        fnBanner,
        fnLen,
      };
    });

    expect(result.addDupResult).toBeNull();
    expect(result.bannerAfterAddDup).toContain('A');
    expect(result.lenAfterAddDup).toBe(2);
    expect(result.syncTxError).toContain('A');
    expect(result.intraBatchError).toContain('Z');
    expect(result.asyncTxError).toContain('B');
    expect(result.canUndoBefore).toBe(true);
    expect(result.valAfterUndo).toBe(15);
    expect(result.rowsAfterAll).toEqual([
      { id: 'A', val: 15 },
      { id: 'B', val: 20 },
    ]);
    expect(result.fnDupAdd).toBeNull();
    expect(result.fnBanner).toContain('X');
    expect(result.fnLen).toBe(1);
    expect(errors).toEqual([]);
  });

  test('TB21: reports missing edit targets and fails mixed batches atomically without false commits or history', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb21-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      let cellEdits = 0;
      const editErrors: string[] = [];
      const table = new PallattuTable(host, {
        rows: [{ id: 'A', val: 10 }],
        rowKey: 'id',
        editable: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'val', label: 'Val', width: 120, editable: true, editor: 'number' },
        ],
        onCellEdit: () => {
          cellEdits += 1;
        },
        onEditError: (err) => {
          editErrors.push(err.message);
        },
      });

      const okMissing = await table.commitCellChanges([
        { rowKey: 'MISSING', columnKey: 'val', previousValue: 1, nextValue: 99, row: { id: 'MISSING', val: 1 } },
      ]);
      const banner1 = host.querySelector('.pt-table-edit-banner')?.textContent ?? '';
      const valAfterMissing = table.getRows()[0]?.val;
      const canUndoAfterMissing = table.canUndoEdit;

      const okMixed = await table.commitCellChanges([
        { rowKey: 'A', columnKey: 'val', previousValue: 10, nextValue: 55, row: table.getRows()[0]! },
        { rowKey: 'GHOST', columnKey: 'val', previousValue: 2, nextValue: 88, row: { id: 'GHOST', val: 2 } },
      ]);
      const banner2 = host.querySelector('.pt-table-edit-banner')?.textContent ?? '';
      const valAfterMixed = table.getRows()[0]?.val;
      const canUndoAfterMixed = table.canUndoEdit;

      table.destroy();
      return {
        okMissing,
        banner1,
        valAfterMissing,
        canUndoAfterMissing,
        okMixed,
        banner2,
        valAfterMixed,
        canUndoAfterMixed,
        cellEdits,
        editErrors,
      };
    });

    expect(result.okMissing).toBe(false);
    expect(result.banner1).toContain('MISSING');
    expect(result.valAfterMissing).toBe(10);
    expect(result.canUndoAfterMissing).toBe(false);
    expect(result.okMixed).toBe(false);
    expect(result.banner2).toContain('GHOST');
    expect(result.valAfterMixed).toBe(10);
    expect(result.canUndoAfterMixed).toBe(false);
    expect(result.cellEdits).toBe(0);
    expect(result.editErrors).toHaveLength(2);
    expect(errors).toEqual([]);
  });

  test('TB22: sends the actual edited row proposal to onRowEditCommit for rows without IDs across sorting and filtering', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb22-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const proposals: Array<{ rowKey: string; val: unknown; name: unknown }> = [];
      const table = new PallattuTable(host, {
        rows: [
          { name: 'First', val: 10 },
          { name: 'Second', val: 20 },
          { name: 'Third', val: 30 },
        ],
        editable: true,
        editMode: 'row',
        searchable: true,
        exportable: false,
        columns: [
          { key: 'name', label: 'Name', width: 120, editable: true },
          { key: 'val', label: 'Val', width: 120, editable: true, editor: 'number' },
        ],
        onRowEditCommit: (rowKey, _changes, nextRow) => {
          proposals.push({ rowKey, val: nextRow.val, name: nextRow.name });
          return true;
        },
      });

      const editValField = (next: string) => {
        const input = host.querySelector<HTMLInputElement>('[data-pt-row-edit-field="val"]')!;
        input.value = next;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      };

      // 1. Edit second row (__row_1) from 20 -> 44
      table.startRowEdit('__row_1', 'val');
      editValField('44');
      const ok1 = await table.commitRowEdit();
      const valAfter1 = table.getRows()[1]?.val;

      // 2. Sort descending by val and filter to 'Second' (display index 0, source index 1), then edit 44 -> 55
      table.setSorts([{ key: 'val', direction: 'desc' }]);
      table.setSearchQuery('Second');
      table.startRowEdit('__row_1', 'val');
      editValField('55');
      const ok2 = await table.commitRowEdit();
      const rowsAfter2 = table.getRows().map((r) => ({ name: r.name, val: r.val }));

      table.destroy();
      return { proposals, ok1, valAfter1, ok2, rowsAfter2 };
    });

    expect(result.ok1).toBe(true);
    expect(result.valAfter1).toBe(44);
    expect(result.ok2).toBe(true);
    expect(result.proposals).toEqual([
      { rowKey: '__row_1', name: 'Second', val: 44 },
      { rowKey: '__row_1', name: 'Second', val: 55 },
    ]);
    expect(result.rowsAfter2).toEqual([
      { name: 'First', val: 10 },
      { name: 'Second', val: 55 },
      { name: 'Third', val: 30 },
    ]);
    expect(errors).toEqual([]);
  });

  test('TB23: prevents hidden selections from changing data across filter, pagination, collapsed groups, and hidden columns', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb23-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      // 1. Filter hides selected row A
      const table = new PallattuTable(host, {
        rows: [
          { id: 'A', group: 'G1', val: 10, extra: 100 },
          { id: 'B', group: 'G1', val: 20, extra: 200 },
          { id: 'C', group: 'G2', val: 30, extra: 300 },
        ],
        rowKey: 'id',
        editable: true,
        searchable: true,
        columnFilters: true,
        pagination: { pageSize: 2, currentPage: 0 },
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'group', label: 'Group', width: 80, editable: false },
          { key: 'val', label: 'Val', width: 100, editable: true, editor: 'number' },
          { key: 'extra', label: 'Extra', width: 100, editable: true, editor: 'number' },
        ],
      });

      // Select A:val, filter to B -> range reconciles empty; clear/copy/Delete/fill do nothing to A
      table.setCellRange({ rowKey: 'A', columnKey: 'val' }, { rowKey: 'A', columnKey: 'val' });
      table.setSearchQuery('B');
      const rangeAfterFilter = table.getSelectedCellRange();
      const copyAfterFilter = table.copySelectionToTsv();
      const clearAfterFilter = await table.clearSelectedCells();
      const fillAfterFilter = await table.fillDown();
      table.setSearchQuery('');
      const aAfterFilter = table.getRows().find((r) => r.id === 'A')?.val;

      // 2. Pagination: select A:val on page 0, move to page 1 (showing C), attempt clear/copy -> A untouched
      table.setPage(0);
      table.setCellRange({ rowKey: 'A', columnKey: 'val' }, { rowKey: 'A', columnKey: 'val' });
      table.setPage(1);
      const rangeAfterPage = table.getSelectedCellRange();
      const clearAfterPage = await table.clearSelectedCells();
      table.setPage(0);
      const aAfterPage = table.getRows().find((r) => r.id === 'A')?.val;

      // 3. Collapsed group: group by 'group', select A:val, collapse G1, Delete/clear/copy -> A untouched
      table.setGroupBy('group');
      table.setCellRange({ rowKey: 'A', columnKey: 'val' }, { rowKey: 'A', columnKey: 'val' });
      table.collapseAllGroups();
      const rangeAfterCollapse = table.getSelectedCellRange();
      const copyAfterCollapse = table.copySelectionToTsv();
      const clearAfterCollapse = await table.clearSelectedCells();
      table.expandAllGroups();
      table.setGroupBy(undefined);
      const aAfterCollapse = table.getRows().find((r) => r.id === 'A')?.val;

      // 4. Hidden column: select A:extra, hide extra, clear/copy -> extra untouched
      table.setCellRange({ rowKey: 'A', columnKey: 'extra' }, { rowKey: 'A', columnKey: 'extra' });
      table.setColumnVisibility('extra', false);
      const rangeAfterHideCol = table.getSelectedCellRange();
      const copyAfterHideCol = table.copySelectionToTsv();
      const clearAfterHideCol = await table.clearSelectedCells();
      table.setColumnVisibility('extra', true);
      const extraAfterHideCol = table.getRows().find((r) => r.id === 'A')?.extra;

      table.destroy();
      return {
        rangeAfterFilter,
        copyAfterFilter,
        clearAfterFilter,
        fillAfterFilter,
        aAfterFilter,
        rangeAfterPage,
        clearAfterPage,
        aAfterPage,
        rangeAfterCollapse,
        copyAfterCollapse,
        clearAfterCollapse,
        aAfterCollapse,
        rangeAfterHideCol,
        copyAfterHideCol,
        clearAfterHideCol,
        extraAfterHideCol,
      };
    });

    expect(result.rangeAfterFilter).toEqual([]);
    expect(result.copyAfterFilter).toBe('');
    expect(result.clearAfterFilter).toBe(false);
    expect(result.fillAfterFilter).toBe(false);
    expect(result.aAfterFilter).toBe(10);
    expect(result.rangeAfterPage).toEqual([]);
    expect(result.clearAfterPage).toBe(false);
    expect(result.aAfterPage).toBe(10);
    expect(result.rangeAfterCollapse).toEqual([]);
    expect(result.copyAfterCollapse).toBe('');
    expect(result.clearAfterCollapse).toBe(false);
    expect(result.aAfterCollapse).toBe(10);
    expect(result.rangeAfterHideCol).toEqual([]);
    expect(result.copyAfterHideCol).toBe('');
    expect(result.clearAfterHideCol).toBe(false);
    expect(result.extraAfterHideCol).toBe(100);
    expect(errors).toEqual([]);
  });

  test('TB24: keeps active cell and range anchor aligned with setFocusedRowKey across Enter, F2, typing, paste, and Delete', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb24-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const editedCells: Array<{ rowKey: string; columnKey: string; nextValue: unknown }> = [];
      const table = new PallattuTable(host, {
        rows: [
          { id: 'A', val: 10 },
          { id: 'B', val: 20 },
          { id: 'C', val: 30 },
        ],
        rowKey: 'id',
        editable: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'val', label: 'Val', width: 120, editable: true, editor: 'number' },
        ],
        onCellEdit: (changes) => {
          for (const c of changes) editedCells.push({ rowKey: c.rowKey, columnKey: c.columnKey, nextValue: c.nextValue });
        },
      });

      const scroller = host.querySelector<HTMLElement>('.pt-table-scroller')!;
      table.setCellRange({ rowKey: 'B', columnKey: 'val' }, { rowKey: 'B', columnKey: 'val' });
      table.setFocusedRowKey('C');

      const rangeAfterFocus = table.getSelectedCellRange();

      // 1. Enter opens editor on C
      scroller.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      const enterTargetRow = host
        .querySelector('input[type="number"], .pt-table-cell-editor')
        ?.closest('[data-pt-row-key]')
        ?.getAttribute('data-pt-row-key');
      scroller.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      table.cancelCellEdit();

      // 2. F2 opens editor on C
      scroller.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2', bubbles: true }));
      const f2TargetRow = host
        .querySelector('input[type="number"], .pt-table-cell-editor')
        ?.closest('[data-pt-row-key]')
        ?.getAttribute('data-pt-row-key');
      table.cancelCellEdit();

      // 3. Typing '9' starts editor on C and committing updates C -> 9
      scroller.dispatchEvent(new KeyboardEvent('keydown', { key: '9', bubbles: true }));
      const typedInput = host.querySelector<HTMLInputElement>('[data-pt-row-key="C"] input');
      const typedTargetRow = typedInput?.closest('[data-pt-row-key]')?.getAttribute('data-pt-row-key') ?? null;
      if (typedInput) {
        typedInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      }
      await new Promise((r) => setTimeout(r, 20));
      const cAfterType = table.getRows().find((r) => r.id === 'C')?.val;

      // 4. Paste '77' targets C
      const dt = new DataTransfer();
      dt.setData('text/plain', '77');
      scroller.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 20));
      const cAfterPaste = table.getRows().find((r) => r.id === 'C')?.val;

      // 5. Delete clears C
      scroller.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
      await new Promise((r) => setTimeout(r, 20));
      const cAfterDelete = table.getRows().find((r) => r.id === 'C')?.val;
      const bVal = table.getRows().find((r) => r.id === 'B')?.val;

      table.destroy();
      return {
        rangeAfterFocus,
        enterTargetRow,
        f2TargetRow,
        typedTargetRow,
        cAfterType,
        cAfterPaste,
        cAfterDelete,
        bVal,
        editedCells,
      };
    });

    expect(result.rangeAfterFocus).toEqual([{ rowKey: 'C', columnKey: 'val' }]);
    expect(result.enterTargetRow).toBe('C');
    expect(result.f2TargetRow).toBe('C');
    expect(result.typedTargetRow).toBe('C');
    expect(result.cAfterType).toBe(9);
    expect(result.cAfterPaste).toBe(77);
    expect(result.cAfterDelete).toBeNull();
    expect(result.bVal).toBe(20);
    expect(result.editedCells.every((c) => c.rowKey === 'C')).toBe(true);
    expect(errors).toEqual([]);
  });

  test('TB25: keeps multiline, tabbed, and quoted clipboard values inside one cell on copy/paste and undo', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb25-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rows: [
          { id: 'A', name: 'Line 1\nLine 2', notes: 'Tab\t"Quote"' },
          { id: 'B', name: 'Old B', notes: 'Note B' },
          { id: 'C', name: 'Keep C', notes: 'Keep Note C' },
        ],
        rowKey: 'id',
        editable: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'name', label: 'Name', width: 160, editable: true },
          { key: 'notes', label: 'Notes', width: 160, editable: true },
        ],
      });

      // Copy two-line name from A and paste into B -> C stays untouched
      table.setCellRange({ rowKey: 'A', columnKey: 'name' }, { rowKey: 'A', columnKey: 'name' });
      const copiedName = table.copySelectionToTsv();
      table.setCellRange({ rowKey: 'B', columnKey: 'name' }, { rowKey: 'B', columnKey: 'name' });
      const pasteNameRes = await table.pasteTsv(`${copiedName}\r\n`);
      const bNameAfterPaste = table.getRows()[1]?.name;
      const cNameAfterPaste = table.getRows()[2]?.name;

      // Copy tabbed/quoted cell from A:notes and paste into B:notes
      table.setCellRange({ rowKey: 'A', columnKey: 'notes' }, { rowKey: 'A', columnKey: 'notes' });
      const copiedNotes = table.copySelectionToTsv();
      table.setCellRange({ rowKey: 'B', columnKey: 'notes' }, { rowKey: 'B', columnKey: 'notes' });
      const pasteNotesRes = await table.pasteTsv(copiedNotes);
      const bNotesAfterPaste = table.getRows()[1]?.notes;
      const cNotesAfterPaste = table.getRows()[2]?.notes;

      await table.undoEdit();
      const bNotesAfterUndo1 = table.getRows()[1]?.notes;
      await table.undoEdit();
      const bNameAfterUndo2 = table.getRows()[1]?.name;

      table.destroy();
      return {
        copiedName,
        pasteNameRes,
        bNameAfterPaste,
        cNameAfterPaste,
        copiedNotes,
        pasteNotesRes,
        bNotesAfterPaste,
        cNotesAfterPaste,
        bNotesAfterUndo1,
        bNameAfterUndo2,
      };
    });

    expect(result.copiedName).toBe('"Line 1\nLine 2"');
    expect(result.pasteNameRes).toEqual({ applied: 1, rejected: [] });
    expect(result.bNameAfterPaste).toBe('Line 1\nLine 2');
    expect(result.cNameAfterPaste).toBe('Keep C');
    expect(result.pasteNotesRes).toEqual({ applied: 1, rejected: [] });
    expect(result.bNotesAfterPaste).toBe('Tab\t"Quote"');
    expect(result.cNotesAfterPaste).toBe('Keep Note C');
    expect(result.bNotesAfterUndo1).toBe('Note B');
    expect(result.bNameAfterUndo2).toBe('Old B');
    expect(errors).toEqual([]);
  });

  test('TB26: validates fill values against destination column parser, types, choices, and dates', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb26-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const editErrors: string[] = [];
      const table = new PallattuTable(host, {
        rows: [
          { id: 'R1', src: 'Alpha', num: 10, dt: '2025-01-01', choice: 'Open', parsed: 1 },
          { id: 'R2', src: '2025-03-15', num: 20, dt: '2025-01-02', choice: 'Closed', parsed: 2 },
          { id: 'R3', src: '#42', num: 30, dt: '2025-01-03', choice: 'Open', parsed: 3 },
        ],
        rowKey: 'id',
        editable: true,
        searchable: false,
        exportable: false,
        onEditError: (err) => {
          editErrors.push(err.message);
        },
        columns: [
          { key: 'src', label: 'Source', width: 100, editable: true },
          { key: 'num', label: 'Number', width: 90, editable: true, editor: 'number' },
          { key: 'dt', label: 'Date', width: 110, editable: true, editor: 'date' },
          { key: 'choice', label: 'Choice', width: 100, editable: true, editor: 'select', editorOptions: ['Open', 'Closed'] },
          {
            key: 'parsed',
            label: 'Parsed',
            width: 100,
            editable: true,
            valueParser: (raw) => {
              const n = Number(raw.replace(/^#/, ''));
              if (!Number.isFinite(n)) throw new Error('Invalid #code');
              return n;
            },
          },
        ],
      });

      // 1. Fill Right from 'Alpha' across number, date, select, custom parser -> all rejected, row unchanged
      table.setCellRange({ rowKey: 'R1', columnKey: 'src' }, { rowKey: 'R1', columnKey: 'parsed' });
      const okAlpha = await table.fillRight();
      const banner1 = host.querySelector('.pt-table-edit-banner')?.textContent ?? '';
      const r1After = { ...table.getRows()[0]! };

      // 2. Fill Right on R2 ('2025-03-15') into date only -> succeeds cleanly
      table.setCellRange({ rowKey: 'R2', columnKey: 'src' }, { rowKey: 'R2', columnKey: 'dt' });
      const okDate = await table.fillRight();
      const r2DtAfter = table.getRows()[1]?.dt;
      const r2NumAfter = table.getRows()[1]?.num;

      // 3. Fill Right on R3 ('#42') -> custom valueParser converts to 42 while dt/choice reject
      table.setCellRange({ rowKey: 'R3', columnKey: 'src' }, { rowKey: 'R3', columnKey: 'parsed' });
      const okParsed = await table.fillRight();
      const r3ParsedAfter = table.getRows()[2]?.parsed;
      const r3ChoiceAfter = table.getRows()[2]?.choice;

      table.destroy();
      return {
        okAlpha,
        banner1,
        r1After,
        okDate,
        r2DtAfter,
        r2NumAfter,
        okParsed,
        r3ParsedAfter,
        r3ChoiceAfter,
        editErrorsCount: editErrors.length,
      };
    });

    expect(result.okAlpha).toBe(false);
    expect(result.banner1.length).toBeGreaterThan(0);
    expect(result.r1After).toEqual({
      id: 'R1',
      src: 'Alpha',
      num: 10,
      dt: '2025-01-01',
      choice: 'Open',
      parsed: 1,
    });
    expect(result.okDate).toBe(true);
    expect(result.r2DtAfter).toBe('2025-03-15');
    expect(result.r2NumAfter).toBe(20);
    expect(result.okParsed).toBe(true);
    expect(result.r3ParsedAfter).toBe(42);
    expect(result.r3ChoiceAfter).toBe('Open');
    expect(result.editErrorsCount).toBeGreaterThanOrEqual(2);
    expect(errors).toEqual([]);
  });

  test('TB27: rejects invalid pasted numbers and impossible calendar dates while preserving valid pastes and blanks', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb27-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rows: [{ id: 'R1', num: 10, dt: '2025-01-15' }],
        rowKey: 'id',
        editable: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80, editable: false },
          { key: 'num', label: 'Num', width: 120, editable: true, editor: 'number' },
          { key: 'dt', label: 'Date', width: 140, editable: true, editor: 'date' },
        ],
      });

      const invalidNumbers: Array<{ input: string; applied: number; numAfter: unknown }> = [];
      table.setCellRange({ rowKey: 'R1', columnKey: 'num' }, { rowKey: 'R1', columnKey: 'num' });
      for (const bad of ['$', '1 2', '1,2', '$10%']) {
        const res = await table.pasteTsv(bad);
        invalidNumbers.push({ input: bad, applied: res.applied, numAfter: table.getRows()[0]?.num });
      }
      const validNumRes = await table.pasteTsv('-$1,234.50');
      const validNumAfter = table.getRows()[0]?.num;

      const invalidDates: Array<{ input: string; applied: number; dtAfter: unknown }> = [];
      table.setCellRange({ rowKey: 'R1', columnKey: 'dt' }, { rowKey: 'R1', columnKey: 'dt' });
      for (const bad of ['2025-02-30', '2025-02-29', '2025-04-31']) {
        const res = await table.pasteTsv(bad);
        invalidDates.push({ input: bad, applied: res.applied, dtAfter: table.getRows()[0]?.dt });
      }
      const leapRes = await table.pasteTsv('2024-02-29');
      const leapAfter = table.getRows()[0]?.dt;

      table.destroy();
      return {
        invalidNumbers,
        validNumRes,
        validNumAfter,
        invalidDates,
        leapRes,
        leapAfter,
      };
    });

    expect(result.invalidNumbers.every((x) => x.applied === 0 && x.numAfter === 10)).toBe(true);
    expect(result.validNumRes.applied).toBe(1);
    expect(result.validNumAfter).toBe(-1234.5);
    expect(result.invalidDates.every((x) => x.applied === 0 && x.dtAfter === '2025-01-15')).toBe(true);
    expect(result.leapRes.applied).toBe(1);
    expect(result.leapAfter).toBe('2024-02-29');
    expect(errors).toEqual([]);
  });

  test('TB28: keeps disjoint vertical and horizontal fill regions independent with atomic undo and overlap rejection', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb28-host';
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rows: [
          { id: 'A', v: 10, c1: 10, c2: 20, c3: 30, c4: 40, c5: 50 },
          { id: 'B', v: 20, c1: 1, c2: 2, c3: 3, c4: 4, c5: 5 },
          { id: 'C', v: 30, c1: 1, c2: 2, c3: 3, c4: 4, c5: 5 },
          { id: 'D', v: 40, c1: 1, c2: 2, c3: 3, c4: 4, c5: 5 },
          { id: 'E', v: 50, c1: 1, c2: 2, c3: 3, c4: 4, c5: 5 },
        ],
        rowKey: 'id',
        editable: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 60, editable: false },
          { key: 'v', label: 'V', width: 80, editable: true, editor: 'number' },
          { key: 'c1', label: 'C1', width: 60, editable: true, editor: 'number' },
          { key: 'c2', label: 'C2', width: 60, editable: true, editor: 'number' },
          { key: 'c3', label: 'C3', width: 60, editable: true, editor: 'number' },
          { key: 'c4', label: 'C4', width: 60, editable: true, editor: 'number' },
          { key: 'c5', label: 'C5', width: 60, editable: true, editor: 'number' },
        ],
      });

      // 1. Disjoint vertical ranges A:B and D:E in column v -> [10, 10, 30, 40, 40], single undo restores
      table.setCellRanges([
        { start: { rowKey: 'A', columnKey: 'v' }, end: { rowKey: 'B', columnKey: 'v' } },
        { start: { rowKey: 'D', columnKey: 'v' }, end: { rowKey: 'E', columnKey: 'v' } },
      ]);
      const downOk = await table.fillDown();
      const vAfterDown = table.getRows().map((r) => r.v);
      await table.undoEdit();
      const vAfterUndo = table.getRows().map((r) => r.v);

      // 2. Disjoint horizontal ranges c1:c2 and c4:c5 on row A -> [10, 10, 30, 40, 40], single undo restores
      table.setCellRanges([
        { start: { rowKey: 'A', columnKey: 'c1' }, end: { rowKey: 'A', columnKey: 'c2' } },
        { start: { rowKey: 'A', columnKey: 'c4' }, end: { rowKey: 'A', columnKey: 'c5' } },
      ]);
      const rightOk = await table.fillRight();
      const aAfterRight = [table.getRows()[0]!.c1, table.getRows()[0]!.c2, table.getRows()[0]!.c3, table.getRows()[0]!.c4, table.getRows()[0]!.c5];
      await table.undoEdit();
      const aAfterUndo = [table.getRows()[0]!.c1, table.getRows()[0]!.c2, table.getRows()[0]!.c3, table.getRows()[0]!.c4, table.getRows()[0]!.c5];

      // 3. Conflicting overlapping vertical ranges A:C and B:D -> rejected cleanly without modifying rows
      table.setCellRanges([
        { start: { rowKey: 'A', columnKey: 'v' }, end: { rowKey: 'C', columnKey: 'v' } },
        { start: { rowKey: 'B', columnKey: 'v' }, end: { rowKey: 'D', columnKey: 'v' } },
      ]);
      const overlapOk = await table.fillDown();
      const bannerAfterOverlap = host.querySelector('.pt-table-edit-banner')?.textContent ?? '';
      const vAfterOverlap = table.getRows().map((r) => r.v);

      table.destroy();
      return {
        downOk,
        vAfterDown,
        vAfterUndo,
        rightOk,
        aAfterRight,
        aAfterUndo,
        overlapOk,
        bannerAfterOverlap,
        vAfterOverlap,
      };
    });

    expect(result.downOk).toBe(true);
    expect(result.vAfterDown).toEqual([10, 10, 30, 40, 40]);
    expect(result.vAfterUndo).toEqual([10, 20, 30, 40, 50]);
    expect(result.rightOk).toBe(true);
    expect(result.aAfterRight).toEqual([10, 10, 30, 40, 40]);
    expect(result.aAfterUndo).toEqual([10, 20, 30, 40, 50]);
    expect(result.overlapOk).toBe(false);
    expect(result.bannerAfterOverlap).toContain('Overlapping');
    expect(result.vAfterOverlap).toEqual([10, 20, 30, 40, 50]);
    expect(errors).toEqual([]);
  });

  test('TB29: setState query changes reset allMatching selection while sort preserves it and explicit restore works', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const selectionEvents: number[] = [];
      const descriptors: Array<{ mode: string; selectedCount: number; totalMatchingRows: number; excludedRowKeys: string[] }> = [];
      const table = new PallattuTable(host, {
        rows: [
          { id: '1', name: 'Alpha', dept: 'Eng' },
          { id: '2', name: 'Beta', dept: 'Sales' },
          { id: '3', name: 'Gamma', dept: 'Eng' },
        ],
        rowKey: 'id',
        selectable: true,
        searchable: true,
        onSelectionChange: (rows) => selectionEvents.push(rows.length),
        onSelectionDescriptorChange: (d) =>
          descriptors.push({
            mode: d.mode,
            selectedCount: d.selectedCount,
            totalMatchingRows: d.totalMatchingRows,
            excludedRowKeys: d.excludedRowKeys,
          }),
        columns: [
          { key: 'id', label: 'ID', width: 70 },
          { key: 'name', label: 'Name', width: 120, sortable: true },
          { key: 'dept', label: 'Dept', width: 120 },
        ],
      });

      // Filter to Alpha, select all matching (1 row)
      table.setSearchQuery('Alpha');
      table.selectAllMatching();
      const countMatched = table.getSelectedCount();

      // Sort via setState -> keeps allMatching selection
      table.setState({ sorts: [{ key: 'name', direction: 'desc' }] });
      const descAfterSort = table.getSelectionDescriptor();

      // Clear searchQuery via setState -> resets allMatching (does NOT silently grow to 3)
      table.setState({ searchQuery: '' });
      const descAfterClearSearch = table.getSelectionDescriptor();
      const countAfterClearSearch = table.getSelectedCount();

      // Re-filter via columnFilters, selectAllMatching, then clear columnFilters via setState -> resets
      table.setColumnFilter('dept', 'Eng');
      table.selectAllMatching();
      table.setState({ columnFilters: {} });
      const countAfterClearColFilter = table.getSelectedCount();

      // Explicit selection restoration alongside searchQuery reset is honored
      table.setState({ searchQuery: 'Alpha', selectionMode: 'allMatching' });
      table.setState({ searchQuery: '', selectionMode: 'allMatching', excludedRowKeys: ['2'] });
      const descAfterRestore = table.getSelectionDescriptor();

      table.destroy();
      host.remove();
      return {
        countMatched,
        descAfterSort,
        descAfterClearSearch,
        countAfterClearSearch,
        countAfterClearColFilter,
        descAfterRestore,
        selectionEvents,
        descriptors,
      };
    });

    expect(result.countMatched).toBe(1);
    expect(result.descAfterSort.mode).toBe('allMatching');
    expect(result.descAfterSort.selectedCount).toBe(1);
    expect(result.descAfterClearSearch.mode).toBe('explicit');
    expect(result.descAfterClearSearch.totalMatchingRows).toBe(3);
    expect(result.countAfterClearSearch).toBe(0);
    expect(result.countAfterClearColFilter).toBe(0);
    expect(result.descAfterRestore.mode).toBe('allMatching');
    expect(result.descAfterRestore.selectedCount).toBe(2);
    expect(result.descAfterRestore.excludedRowKeys).toEqual(['2']);
    expect(errors).toEqual([]);
  });

  test('TB30: Table.update() replaces remote row model cleanly across remote A -> B, remote -> local, and local -> remote', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const cols = [
        { key: 'id', label: 'ID', width: 90 },
        { key: 'name', label: 'Name', width: 160 },
      ];

      let callsA = 0;
      let abortedA = 0;
      let resolveDelayedA!: (val: { rows: Array<Record<string, unknown>>; totalRows: number }) => void;
      const sourceA = {
        blockSize: 10,
        async getRows(req: { searchQuery: string; signal?: AbortSignal }) {
          callsA += 1;
          req.signal?.addEventListener('abort', () => { abortedA += 1; });
          if (req.searchQuery === 'hang') {
            return new Promise<{ rows: Array<Record<string, unknown>>; totalRows: number }>((res) => {
              resolveDelayedA = res;
            });
          }
          return { rows: [{ id: 'A-1', name: 'Source A' }], totalRows: 1 };
        },
      };

      let callsB = 0;
      let failB = false;
      const sourceB = {
        blockSize: 10,
        async getRows() {
          callsB += 1;
          if (failB) throw new Error('Source B temporary failure');
          return { rows: [{ id: 'B-1', name: 'Source B' }], totalRows: 1 };
        },
      };

      const table = new PallattuTable(host, {
        rows: [],
        rowKey: 'id',
        searchable: true,
        columns: cols,
        remoteRowSource: sourceA,
      });

      await new Promise((r) => setTimeout(r, 30));
      const textInitialA = host.textContent ?? '';

      // Trigger in-flight request on A, then switch to B while A is pending
      table.setSearchQuery('hang');
      const callsABeforeSwitch = callsA;
      table.update({
        rows: [],
        rowKey: 'id',
        searchable: true,
        columns: cols,
        remoteRowSource: sourceB,
      });
      await new Promise((r) => setTimeout(r, 30));

      // Resolve delayed A response -> must be ignored
      resolveDelayedA({ rows: [{ id: 'A-LATE', name: 'Late Source A' }], totalRows: 1 });
      await new Promise((r) => setTimeout(r, 30));
      const textAfterSwitchToB = host.textContent ?? '';
      const callsAAfterSwitch = callsA;

      // Force B failure then retry -> calls B (not A)
      failB = true;
      table.refreshRemote();
      await new Promise((r) => setTimeout(r, 30));
      const hasBannerOnBError = (host.querySelector('.pd-remote-banner, [data-pt-remote-banner]')?.textContent ?? host.textContent ?? '').includes('Source B temporary failure');
      failB = false;
      table.retryRemote();
      await new Promise((r) => setTimeout(r, 30));
      const textAfterRetryB = host.textContent ?? '';

      // Switch from Remote B -> Local rows while B had an error banner
      failB = true;
      table.refreshRemote();
      await new Promise((r) => setTimeout(r, 30));
      table.update({
        rows: [{ id: 'L-1', name: 'Local Row 1' }, { id: 'L-2', name: 'Local Row 2' }],
        rowKey: 'id',
        searchable: true,
        pagination: { pageSize: 10 },
        state: { searchQuery: '' },
        columns: cols,
      });
      await new Promise((r) => setTimeout(r, 20));
      const callsBAfterToLocal = callsB;
      const textAfterToLocal = host.textContent ?? '';
      table.setSearchQuery('Row 2');
      await new Promise((r) => setTimeout(r, 20));
      const callsBAfterLocalFilter = callsB;
      const textAfterLocalFilter = host.textContent ?? '';
      table.setSearchQuery('');
      const remoteStatsLocal = table.getRemoteStats();

      // Switch from Local -> Remote B again -> must fetch B immediately and hide local rows
      failB = false;
      table.update({
        rows: [],
        rowKey: 'id',
        searchable: true,
        columns: cols,
        remoteRowSource: sourceB,
      });
      await new Promise((r) => setTimeout(r, 30));
      const textAfterLocalToRemote = host.textContent ?? '';
      const callsBAfterLocalToRemote = callsB;

      table.destroy();
      host.remove();
      return {
        textInitialA,
        callsABeforeSwitch,
        callsAAfterSwitch,
        abortedA,
        textAfterSwitchToB,
        hasBannerOnBError,
        textAfterRetryB,
        callsBAfterToLocal,
        textAfterToLocal,
        callsBAfterLocalFilter,
        textAfterLocalFilter,
        remoteStatsLocal,
        textAfterLocalToRemote,
        callsBAfterLocalToRemote,
      };
    });

    expect(result.textInitialA).toContain('Source A');
    expect(result.abortedA).toBe(1);
    expect(result.callsAAfterSwitch).toBe(result.callsABeforeSwitch);
    expect(result.textAfterSwitchToB).toContain('Source B');
    expect(result.textAfterSwitchToB).not.toContain('Late Source A');
    expect(result.hasBannerOnBError).toBe(true);
    expect(result.textAfterRetryB).toContain('Source B');
    expect(result.remoteStatsLocal).toBeNull();
    expect(result.textAfterToLocal).toContain('Local Row 1');
    expect(result.textAfterToLocal).toContain('Local Row 2');
    expect(result.textAfterToLocal).not.toContain('Source B temporary failure');
    expect(result.callsBAfterLocalFilter).toBe(result.callsBAfterToLocal);
    expect(result.textAfterLocalFilter).toContain('Local Row 2');
    expect(result.textAfterLocalFilter).not.toContain('Local Row 1');
    expect(result.callsBAfterLocalToRemote).toBeGreaterThan(result.callsBAfterToLocal);
    expect(result.textAfterLocalToRemote).toContain('Source B');
    expect(result.textAfterLocalToRemote).not.toContain('Local Row 1');
    expect(errors).toEqual([]);
  });

  test('TB31: failed remote query clears stale row counts, selection, and header checkbox until retry succeeds', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      let mode: 'initial' | 'reject' | 'recovered' | 'empty' = 'initial';
      const descriptors: Array<{ mode: string; totalMatchingRows: number; selectedCount: number }> = [];
      const table = new PallattuTable(host, {
        rows: [],
        rowKey: 'id',
        selectable: true,
        searchable: true,
        onSelectionDescriptorChange: (d) =>
          descriptors.push({
            mode: d.mode,
            totalMatchingRows: d.totalMatchingRows,
            selectedCount: d.selectedCount,
          }),
        columns: [
          { key: 'id', label: 'ID', width: 90 },
          { key: 'name', label: 'Name', width: 160 },
        ],
        remoteRowSource: {
          blockSize: 10,
          async getRows(req) {
            if (mode === 'reject') throw new Error('Search backend unavailable');
            if (mode === 'empty') return { rows: [], totalRows: 0 };
            if (mode === 'recovered') {
              return {
                rows: Array.from({ length: Math.min(10, Math.max(0, 5 - req.startRow)) }, (_, i) => ({
                  id: `REC-${req.startRow + i + 1}`,
                  name: `Recovered ${req.startRow + i + 1}`,
                })),
                totalRows: 5,
              };
            }
            const count = Math.max(0, Math.min(req.endRow, 30) - req.startRow);
            return {
              rows: Array.from({ length: count }, (_, i) => ({
                id: `R-${req.startRow + i + 1}`,
                name: `Item ${req.startRow + i + 1}`,
              })),
              totalRows: 30,
            };
          },
        },
      });

      await new Promise((r) => setTimeout(r, 30));
      table.selectAllMatching();
      const beforeFailStats = table.getRemoteStats();
      const beforeFailCountText = host.textContent ?? '';
      const beforeFailSelected = table.getSelectedCount();

      // Trigger search that rejects
      mode = 'reject';
      table.setSearchQuery('boom');
      const statsWhileLoading = table.getRemoteStats();
      await new Promise((r) => setTimeout(r, 30));

      const statsAfterFail = table.getRemoteStats();
      const countAfterFail = table.getSelectedCount();
      const descAfterFail = table.getSelectionDescriptor();
      const selectAllChk = host.querySelector<HTMLInputElement>('input[aria-label="Select all rows"]')!;
      const chkDisabledAfterFail = selectAllChk.disabled;
      const chkCheckedAfterFail = selectAllChk.checked;
      const countElTextAfterFail = host.querySelector('[data-pt-count]')?.textContent ?? host.textContent ?? '';

      // Calling selectAllMatching while failed must not fabricate 30 selected rows
      table.selectAllMatching();
      const selectedAfterNoopSelectAll = table.getSelectedCount();

      // Retry succeeds with 5 matching rows
      mode = 'recovered';
      table.retryRemote();
      await new Promise((r) => setTimeout(r, 30));
      const statsAfterRetry = table.getRemoteStats();
      table.selectAllMatching();
      const descAfterRetrySelectAll = table.getSelectionDescriptor();

      // Search with empty results -> 0 rows
      mode = 'empty';
      table.setSearchQuery('none');
      await new Promise((r) => setTimeout(r, 30));
      const statsAfterEmpty = table.getRemoteStats();
      const descAfterEmpty = table.getSelectionDescriptor();

      table.destroy();
      host.remove();
      return {
        beforeFailStats,
        beforeFailCountText,
        beforeFailSelected,
        statsWhileLoading,
        statsAfterFail,
        countAfterFail,
        descAfterFail,
        chkDisabledAfterFail,
        chkCheckedAfterFail,
        countElTextAfterFail,
        selectedAfterNoopSelectAll,
        statsAfterRetry,
        descAfterRetrySelectAll,
        statsAfterEmpty,
        descAfterEmpty,
        descriptors,
      };
    });

    expect(result.beforeFailStats?.totalRows).toBe(30);
    expect(result.beforeFailSelected).toBe(30);
    expect(result.statsWhileLoading?.totalRows).toBe(0);
    expect(result.statsAfterFail?.totalRows).toBe(0);
    expect(result.statsAfterFail?.error).toContain('Search backend unavailable');
    expect(result.countAfterFail).toBe(0);
    expect(result.descAfterFail).toMatchObject({
      mode: 'explicit',
      totalMatchingRows: 0,
      selectedCount: 0,
    });
    expect(result.chkDisabledAfterFail).toBe(true);
    expect(result.chkCheckedAfterFail).toBe(false);
    expect(result.countElTextAfterFail).not.toContain('30 selected');
    expect(result.countElTextAfterFail).toContain('0 rows');
    expect(result.selectedAfterNoopSelectAll).toBe(0);
    // Ensure no descriptor emitted during the failed search carried 30 after reset
    expect(result.descriptors.some((d) => d.mode === 'explicit' && d.totalMatchingRows === 30)).toBe(false);
    expect(result.statsAfterRetry?.totalRows).toBe(5);
    expect(result.descAfterRetrySelectAll).toMatchObject({
      mode: 'allMatching',
      totalMatchingRows: 5,
      selectedCount: 5,
    });
    expect(result.statsAfterEmpty?.totalRows).toBe(0);
    expect(result.descAfterEmpty).toMatchObject({
      mode: 'explicit',
      totalMatchingRows: 0,
      selectedCount: 0,
    });
    expect(errors).toEqual([]);
  });

  test('TB32: remote tables are explicitly read-only across paste, direct commit, inline edit, draft, fill, and clear', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      let cellEdits = 0;
      const editErrors: string[] = [];
      const table = new PallattuTable(host, {
        rows: [],
        rowKey: 'id',
        editable: true,
        singleClickEdit: true,
        onCellEdit: () => { cellEdits += 1; },
        onEditError: (err) => { editErrors.push(err.message); },
        columns: [
          { key: 'id', label: 'ID', width: 90 },
          { key: 'val', label: 'Value', width: 120, editable: true, editor: 'number' },
        ],
        remoteRowSource: {
          blockSize: 10,
          async getRows() {
            return {
              rows: [
                { id: 'R-1', val: 12 },
                { id: 'R-2', val: 24 },
              ],
              totalRows: 2,
            };
          },
        },
      });

      await new Promise((r) => setTimeout(r, 30));
      table.setCellRange(
        { rowKey: 'R-1', columnKey: 'val' },
        { rowKey: 'R-1', columnKey: 'val' }
      );

      // Click and dblclick must not open an inline editor or fill handle on remote rows
      const valCell = host.querySelector<HTMLElement>('[data-pt-row-key="R-1"] [data-pt-col-key="val"]')!;
      valCell.click();
      valCell.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      const editorOpenedOnClick =
        host.querySelector('[data-pt-row-key="R-1"] [data-pt-col-key="val"] input, [data-pt-row-key="R-1"] [data-pt-col-key="val"] select, [data-pt-row-key="R-1"] [data-pt-col-key="val"] textarea') !== null ||
        document.querySelector('[data-pt-editor-popup]') !== null;
      const hasFillHandle = host.querySelector('[data-pt-fill-handle]') !== null;

      // API edit entry points reject explicitly with 0 applied, no onCellEdit, and no undo
      const started = table.startCellEdit('R-1', 'val');
      const pasteRes = await table.pasteTsv('444');
      const committed = await table.commitCellChanges([
        { rowKey: 'R-1', columnKey: 'val', previousValue: 12, nextValue: 444, row: { id: 'R-1', val: 12 } },
      ]);
      const cleared = await table.clearSelectedCells();
      table.setCellRange(
        { rowKey: 'R-1', columnKey: 'val' },
        { rowKey: 'R-2', columnKey: 'val' }
      );
      const filledDown = await table.fillDown();

      const bannerText = host.querySelector('.pt-table-edit-banner')?.textContent ?? '';
      const cellTextAfter = host.querySelector('[data-pt-row-key="R-1"] [data-pt-col-key="val"]')?.textContent ?? '';
      const canUndo = table.canUndoEdit;

      table.destroy();
      host.remove();
      return {
        editorOpenedOnClick,
        hasFillHandle,
        started,
        pasteRes,
        committed,
        cleared,
        filledDown,
        bannerText,
        cellTextAfter,
        canUndo,
        cellEdits,
        editErrors,
      };
    });

    expect(result.editorOpenedOnClick).toBe(false);
    expect(result.hasFillHandle).toBe(false);
    expect(result.started).toBe(false);
    expect(result.pasteRes.applied).toBe(0);
    expect(result.pasteRes.rejected[0]).toMatch(/remote/i);
    expect(result.committed).toBe(false);
    expect(result.cleared).toBe(false);
    expect(result.filledDown).toBe(false);
    expect(result.bannerText).toMatch(/remote/i);
    expect(result.cellTextAfter).toBe('12');
    expect(result.canUndo).toBe(false);
    expect(result.cellEdits).toBe(0);
    expect(result.editErrors).toHaveLength(4);
    expect(errors).toEqual([]);
  });

  test('TB33: makes partial remote exports explicit across CSV, XLSX, Print, cache eviction, and exclusions', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const total = 200;
      const allRows = Array.from({ length: total }, (_, i) => ({
        id: `R-${i + 1}`,
        name: `Row ${i + 1}`,
        amount: i + 1,
      }));

      const table = new PallattuTable(host, {
        rows: [],
        rowKey: 'id',
        selectable: true,
        columns: [
          { key: 'id', label: 'ID', width: 90 },
          { key: 'name', label: 'Name', width: 140 },
          { key: 'amount', label: 'Amount', width: 100 },
        ],
        remoteRowSource: {
          blockSize: 50,
          maxCachedBlocks: 2,
          async getRows(req) {
            return {
              rows: allRows.slice(req.startRow, req.endRow),
              totalRows: total,
            };
          },
        },
      });

      await new Promise((r) => setTimeout(r, 40));

      // Select all 200 matching rows, then exclude 2 -> 198 expected vs 48 loaded
      table.selectAllMatching();
      host.querySelector<HTMLInputElement>('input[aria-label="Select row R-1"]')!.click();
      host.querySelector<HTMLInputElement>('input[aria-label="Select row R-2"]')!.click();

      const captureError = (fn: () => unknown): string | null => {
        try {
          fn();
          return null;
        } catch (err) {
          return err instanceof Error ? err.message : String(err);
        }
      };

      const errFilteredCsv = captureError(() => table.exportCsv({ scope: 'filtered' }));
      const errSelectedXlsx = captureError(() => table.exportXlsx({ scope: 'selected' }));
      const errAllPrint = captureError(() => table.buildPrintHtml('Remote Print', 'all'));

      const optInEvents: unknown[] = [];
      const csvFilteredPartial = table.exportCsv({
        scope: 'filtered',
        allowPartialRemote: true,
        onPartialRemoteExport: (info) => optInEvents.push(info),
      });
      const csvAllPartial = table.exportCsv({
        scope: 'all',
        allowPartialRemote: true,
        onPartialRemoteExport: (info) => optInEvents.push(info),
      });
      const xlsxSelectedPartial = table.exportXlsx({
        scope: 'selected',
        allowPartialRemote: true,
        onPartialRemoteExport: (info) => optInEvents.push(info),
      });
      const printFilteredPartial = table.buildPrintHtml('Remote Print', 'filtered', {
        allowPartialRemote: true,
        onPartialRemoteExport: (info) => optInEvents.push(info),
      });

      // Explicit selection cache eviction check: select R-1 (block 0), scroll to block 3 (R-151..R-200),
      // forcing eviction of block 0 (maxCachedBlocks = 2), then select R-160 and export selected.
      table.clearSelection();
      table.setSelectedRowKeys(['R-1']);
      table.scrollToRow('R-150'); // loads further blocks -> Wait: scroll via scrollerEl so blocks 2 & 3 load
      const scroller = host.querySelector<HTMLElement>('.pt-table-scroller')!;
      scroller.scrollTop = 55 * 36; // block 1 (50..99)
      scroller.dispatchEvent(new Event('scroll'));
      await new Promise((r) => setTimeout(r, 40));
      scroller.scrollTop = 120 * 36; // block 2 (100..149) -> evicts block 0!
      scroller.dispatchEvent(new Event('scroll'));
      await new Promise((r) => setTimeout(r, 40));
      table.setSelectedRowKeys(['R-1', 'R-101']);

      let evictedWarning: unknown = null;
      const errEvicted = captureError(() => table.exportCsv({ scope: 'selected' }));
      const csvEvictedPartial = table.exportCsv({
        scope: 'selected',
        allowPartialRemote: true,
        onPartialRemoteExport: (info) => { evictedWarning = info; },
      });

      table.destroy();
      host.remove();
      return {
        errFilteredCsv,
        errSelectedXlsx,
        errAllPrint,
        filteredCsvLines: csvFilteredPartial.trim().split('\r\n').length,
        allCsvLines: csvAllPartial.trim().split('\r\n').length,
        xlsxBytes: xlsxSelectedPartial.byteLength,
        printHasWarning: printFilteredPartial.includes('Partial export: showing 50 of 200'),
        optInEvents,
        errEvicted,
        evictedWarning,
        csvEvictedLines: csvEvictedPartial.trim().split('\r\n').length,
      };
    });

    expect(result.errFilteredCsv).toMatch(/50 of 200/);
    expect(result.errSelectedXlsx).toMatch(/48 of 198/);
    expect(result.errAllPrint).toMatch(/50 of 200/);
    expect(result.filteredCsvLines).toBe(51);
    expect(result.allCsvLines).toBe(51);
    expect(result.xlsxBytes).toBeGreaterThan(200);
    expect(result.printHasWarning).toBe(true);
    expect(result.optInEvents).toEqual([
      { scope: 'filtered', loadedRows: 50, expectedRows: 200, missingRows: 150, reason: 'unloaded-blocks' },
      { scope: 'all', loadedRows: 50, expectedRows: 200, missingRows: 150, reason: 'unloaded-blocks' },
      { scope: 'selected', loadedRows: 48, expectedRows: 198, missingRows: 150, reason: 'unloaded-blocks' },
      { scope: 'filtered', loadedRows: 50, expectedRows: 200, missingRows: 150, reason: 'unloaded-blocks' },
    ]);
    expect(result.errEvicted).toMatch(/1 of 2/);
    expect(result.evictedWarning).toEqual({
      scope: 'selected',
      loadedRows: 1,
      expectedRows: 2,
      missingRows: 1,
      reason: 'evicted-selection',
    });
    expect(result.csvEvictedLines).toBe(2);
    expect(errors).toEqual([]);
  });

  test('TB34: exports exact source-level pivot grand totals in XLSX matching grid footer across unequal groups, count, countDistinct, filters, and subtotals', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;inset:0;height:380px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const readSheet1Xml = (bytes: Uint8Array): string => {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const decoder = new TextDecoder();
        let pos = 0;
        while (pos + 30 <= bytes.length) {
          if (view.getUint32(pos, true) !== 0x04034b50) break;
          const size = view.getUint32(pos + 22, true);
          const nameLen = view.getUint16(pos + 26, true);
          const extraLen = view.getUint16(pos + 28, true);
          const name = decoder.decode(bytes.subarray(pos + 30, pos + 30 + nameLen));
          const start = pos + 30 + nameLen + extraLen;
          if (name === 'xl/worksheets/sheet1.xml') {
            return decoder.decode(bytes.subarray(start, start + size));
          }
          pos = start + size;
        }
        return '';
      };

      const rows = [
        { id: '1', grp: 'X', sub: 'One', val: 10, tag: 'A' },
        { id: '2', grp: 'X', sub: 'Two', val: 20, tag: 'B' },
        { id: '3', grp: 'Y', sub: 'One', val: 90, tag: 'A' },
      ];

      const table = new PallattuTable(host, {
        rows,
        rowKey: 'id',
        searchable: true,
        columns: [
          { key: 'grp', label: 'Group', width: 100 },
          { key: 'sub', label: 'Sub', width: 100 },
          { key: 'val', label: 'Val', width: 100, align: 'right' },
          { key: 'tag', label: 'Tag', width: 90 },
        ],
        pivot: {
          enabled: true,
          rowFields: ['grp', 'sub'],
          columnFields: [],
          values: [
            { field: 'val', aggFunc: 'avg' },
            { field: 'tag', aggFunc: 'count' },
            { field: 'tag', aggFunc: 'countDistinct' },
          ],
          showGrandTotals: true,
        },
      });

      const totalsFooterFull = host.querySelector('[data-pt-totals-row="true"]')?.textContent ?? '';
      const sheetFull = readSheet1Xml(table.exportXlsx());
      const lastRowMatchFull = sheetFull.match(/<row r="5">[\s\S]*?<\/row>/)?.[0] ?? '';

      // Filter to sub=One -> X/One (10, tag A) and Y/One (90, tag A): avg=50, count=2, distinct=1
      table.setColumnFilter('sub', 'One');
      const totalsFooterFiltered = host.querySelector('[data-pt-totals-row="true"]')?.textContent ?? '';
      const sheetFiltered = readSheet1Xml(table.exportXlsx());
      const lastRowMatchFiltered = sheetFiltered.match(/<row r="4">[\s\S]*?<\/row>/)?.[0] ?? '';

      table.destroy();
      host.remove();
      return {
        totalsFooterFull,
        lastRowMatchFull,
        totalsFooterFiltered,
        lastRowMatchFiltered,
      };
    });

    expect(result.totalsFooterFull).toContain('40');
    expect(result.lastRowMatchFull).toContain('<v>40</v>');
    expect(result.lastRowMatchFull).not.toContain('52.5');
    expect(result.lastRowMatchFull).toContain('<v>3</v>');
    expect(result.lastRowMatchFull).toContain('<v>2</v>');

    expect(result.totalsFooterFiltered).toContain('50');
    expect(result.lastRowMatchFiltered).toContain('<v>50</v>');
    expect(result.lastRowMatchFiltered).toContain('<v>2</v>');
    expect(result.lastRowMatchFiltered).toContain('<v>1</v>');
    expect(errors).toEqual([]);
  });

  test('TB35: matches pivot export rows to pivot columns across filtered, selected, and all scopes in CSV, XLSX, and print HTML', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;inset:0;height:380px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const readSheet1Xml = (bytes: Uint8Array): string => {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const decoder = new TextDecoder();
        let pos = 0;
        while (pos + 30 <= bytes.length) {
          if (view.getUint32(pos, true) !== 0x04034b50) break;
          const size = view.getUint32(pos + 22, true);
          const nameLen = view.getUint16(pos + 26, true);
          const extraLen = view.getUint16(pos + 28, true);
          const name = decoder.decode(bytes.subarray(pos + 30, pos + 30 + nameLen));
          const start = pos + 30 + nameLen + extraLen;
          if (name === 'xl/worksheets/sheet1.xml') {
            return decoder.decode(bytes.subarray(start, start + size));
          }
          pos = start + size;
        }
        return '';
      };

      const table = new PallattuTable(host, {
        rows: [
          { id: '1', region: 'North', quarter: 'Q1', revenue: 100 },
          { id: '2', region: 'South', quarter: 'Q2', revenue: 250 },
        ],
        rowKey: 'id',
        selectable: true,
        columns: [
          { key: 'region', label: 'Region', width: 100 },
          { key: 'quarter', label: 'Quarter', width: 90 },
          { key: 'revenue', label: 'Revenue', width: 110, align: 'right' },
        ],
        pivot: {
          enabled: true,
          rowFields: ['region'],
          columnFields: ['quarter'],
          values: [{ field: 'revenue', aggFunc: 'sum' }],
          showRowTotals: true,
          showGrandTotals: true,
        },
      });

      // Filter down to North / Q1 only and select North pivot row
      table.setSearchQuery('North');
      table.selectAllMatching();

      const filteredCsv = table.exportCsv({ scope: 'filtered' });
      const selectedCsv = table.exportCsv({ scope: 'selected' });
      const allCsv = table.exportCsv({ scope: 'all' });

      const allSheet = readSheet1Xml(table.exportXlsx({ scope: 'all' }));
      const filteredSheet = readSheet1Xml(table.exportXlsx({ scope: 'filtered' }));

      const allPrint = table.buildPrintHtml('All Pivot', 'all');
      const selectedPrint = table.buildPrintHtml('Selected Pivot', 'selected');

      table.destroy();
      host.remove();
      return {
        filteredCsv,
        selectedCsv,
        allCsv,
        allSheet,
        filteredSheet,
        allPrint,
        selectedPrint,
      };
    });

    expect(result.filteredCsv.trim().split('\r\n')).toEqual([
      'Region,Revenue (Sum),Revenue (Sum)',
      'North,100,100',
    ]);
    expect(result.selectedCsv).toBe(result.filteredCsv);
    expect(result.allCsv).toContain('North,100,,100');
    expect(result.allCsv).toContain('South,,250,250');

    expect(result.allSheet).toContain('<is><t>Q1</t></is>');
    expect(result.allSheet).toContain('<is><t>Q2</t></is>');
    expect(result.allSheet).toContain('<v>350</v>');
    expect(result.filteredSheet).toContain('<v>100</v>');
    expect(result.filteredSheet).not.toContain('<is><t>South</t></is>');

    expect(result.allPrint).toContain('<td>North</td><td>100</td><td></td><td>100</td>');
    expect(result.allPrint).toContain('<td>South</td><td></td><td>250</td><td>250</td>');
    expect(result.selectedPrint).toContain('<td>North</td><td>100</td><td>100</td>');
    expect(result.selectedPrint).not.toContain('South');
    expect(errors).toEqual([]);
  });

  test('TB36: getSelectedRangeData preserves source row identity across sort, filter, and manual row reordering for rows without IDs', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rows: [
          { name: 'Low', val: 10 },
          { name: 'Mid', val: 20 },
          { name: 'High', val: 30 },
        ],
        columns: [
          { key: 'name', label: 'Name', width: 120 },
          { key: 'val', label: 'Value', width: 100, sortable: true, filterType: 'number' },
        ],
      });

      // 1. Sort descending (30, 20, 10) and select original 3rd row (__row_2, value 30)
      table.setSorts([{ key: 'val', direction: 'desc' }]);
      table.setCellRange(
        { rowKey: '__row_2', columnKey: 'val' },
        { rowKey: '__row_2', columnKey: 'val' }
      );
      const copyAfterSort = table.copySelectionToTsv();
      const rangeAfterSort = table.getSelectedRangeData();

      // 2. Also apply filter excluding Low (10) -> __row_2 still yields 30
      table.setColumnFilter('val', { operator: 'gt', value: 15 });
      const copyAfterFilter = table.copySelectionToTsv();
      const rangeAfterFilter = table.getSelectedRangeData();

      // 3. Clear sort & filter, manually move __row_2 to top -> __row_2 still yields 30
      table.clearAllFilters();
      table.setSorts([]);
      table.moveRowTo('__row_2', '__row_0');
      const rangeAfterReorder = table.getSelectedRangeData();

      table.destroy();
      host.remove();
      return {
        copyAfterSort,
        rangeAfterSort,
        copyAfterFilter,
        rangeAfterFilter,
        rangeAfterReorder,
      };
    });

    expect(result.copyAfterSort).toBe('30');
    expect(result.rangeAfterSort.rowKeys).toEqual(['__row_2']);
    expect(result.rangeAfterSort.rows).toEqual([{ name: 'High', val: 30 }]);

    expect(result.copyAfterFilter).toBe('30');
    expect(result.rangeAfterFilter.rowKeys).toEqual(['__row_2']);
    expect(result.rangeAfterFilter.rows).toEqual([{ name: 'High', val: 30 }]);

    expect(result.rangeAfterReorder.rowKeys).toEqual(['__row_2']);
    expect(result.rangeAfterReorder.rows).toEqual([{ name: 'High', val: 30 }]);
    expect(errors).toEqual([]);
  });

  test('TB37: <pallattu-table> preserves local copy-on-write edits across density updates and reconnect while honoring explicit host replacements', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const { registerTableElement } = await import('/packages/table/src/index.ts');
      registerTableElement();

      const el = document.createElement('pallattu-table') as HTMLElement & {
        rows: Array<Record<string, unknown>>;
        options: Record<string, unknown>;
        table: {
          commitCellChanges: (changes: Array<Record<string, unknown>>, recordHistory?: boolean) => Promise<boolean>;
          canUndoEdit: boolean;
        } | null;
      };
      el.setAttribute('editable', 'true');
      el.style.cssText = 'position:fixed;inset:0;height:360px;background:#fff;z-index:10000;';
      const sourceRow = { id: '1', score: 10 };
      el.options = {
        rowKey: 'id',
        mutateRows: false,
        rows: [sourceRow],
        columns: [
          { key: 'id', label: 'ID', width: 80 },
          { key: 'score', label: 'Score', width: 100, editable: true, editor: 'number' },
        ],
      };
      document.body.appendChild(el);
      await new Promise((r) => setTimeout(r, 20));

      // Commit 88 over 10 using copy-on-write (sourceRow.score stays 10)
      await el.table!.commitCellChanges([
        { rowKey: '1', columnKey: 'score', previousValue: 10, nextValue: 88, row: sourceRow },
      ], true);
      const valAfterCommit = el.querySelector('[data-pt-row-key="1"] [data-pt-col-key="score"]')?.textContent ?? '';
      const originalMutated = sourceRow.score;

      // Change density attribute -> must preserve 88 and undo stack!
      el.setAttribute('density', 'compact');
      const valAfterDensity = el.querySelector('[data-pt-row-key="1"] [data-pt-col-key="score"]')?.textContent ?? '';
      const canUndoAfterDensity = el.table!.canUndoEdit;
      const rowsAfterDensity = el.rows;

      // Detach and reconnect -> must still show 88!
      el.remove();
      const rowsWhileDetached = el.rows;
      document.body.appendChild(el);
      await new Promise((r) => setTimeout(r, 20));
      const valAfterReconnect = el.querySelector('[data-pt-row-key="1"] [data-pt-col-key="score"]')?.textContent ?? '';
      const rowsAfterReconnect = el.rows;

      // Explicit host el.rows replacement -> replaces with 250
      el.rows = [{ id: '1', score: 250 }];
      const valAfterHostRows = el.querySelector('[data-pt-row-key="1"] [data-pt-col-key="score"]')?.textContent ?? '';

      // Commit 300, then explicit el.options replacement with rows -> replaces with 500
      await el.table!.commitCellChanges([
        { rowKey: '1', columnKey: 'score', previousValue: 250, nextValue: 300, row: el.rows[0]! },
      ], true);
      el.options = {
        rowKey: 'id',
        mutateRows: false,
        rows: [{ id: '1', score: 500 }],
        columns: [
          { key: 'id', label: 'ID', width: 80 },
          { key: 'score', label: 'Score', width: 100, editable: true, editor: 'number' },
        ],
      };
      const valAfterHostOptions = el.querySelector('[data-pt-row-key="1"] [data-pt-col-key="score"]')?.textContent ?? '';

      el.remove();
      return {
        originalMutated,
        valAfterCommit,
        valAfterDensity,
        canUndoAfterDensity,
        rowsAfterDensity,
        rowsWhileDetached,
        valAfterReconnect,
        rowsAfterReconnect,
        valAfterHostRows,
        valAfterHostOptions,
      };
    });

    expect(result.originalMutated).toBe(10);
    expect(result.valAfterCommit).toBe('88');
    expect(result.valAfterDensity).toBe('88');
    expect(result.canUndoAfterDensity).toBe(true);
    expect(result.rowsAfterDensity).toEqual([{ id: '1', score: 88 }]);
    expect(result.rowsWhileDetached).toEqual([{ id: '1', score: 88 }]);
    expect(result.valAfterReconnect).toBe('88');
    expect(result.rowsAfterReconnect).toEqual([{ id: '1', score: 88 }]);
    expect(result.valAfterHostRows).toBe('250');
    expect(result.valAfterHostOptions).toBe('500');
    expect(errors).toEqual([]);
  });
});
