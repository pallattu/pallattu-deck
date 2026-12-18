import { expect, test } from '@playwright/test';

const DEV_BASE = 'http://127.0.0.1:4173';

test.describe('Table review P2 regressions', () => {
  test('TB38: aria-activedescendant tracks the active data cell across keyboard navigation, virtual scrolling, and sorting', async ({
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
      host.id = 'tb38-host';
      host.style.cssText = 'position:fixed;inset:0;width:680px;height:260px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const rows = Array.from({ length: 120 }, (_, idx) => ({
        id: `R-${idx + 1}`,
        name: `Item ${idx + 1}`,
        score: idx + 1,
      }));

      new PallattuTable(host, {
        rows,
        rowKey: 'id',
        searchable: false,
        exportable: false,
        overscan: 2,
        sortable: true,
        columns: [
          { key: 'id', label: 'ID', width: 90, sortable: true },
          { key: 'name', label: 'Name', width: 220, sortable: true },
          { key: 'score', label: 'Score', width: 120, type: 'number', sortable: true },
        ],
      });
    });

    const grid = page.locator('#tb38-host .pt-table-scroller[role="grid"]');
    await expect(grid).toBeVisible();
    await grid.focus();

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');

    const activeId1 = await grid.getAttribute('aria-activedescendant');
    expect(activeId1).toBeTruthy();

    const resolved1 = page.locator(`[id="${activeId1}"]`);
    await expect(resolved1).toHaveAttribute('role', 'gridcell');
    await expect(resolved1).toHaveAttribute('data-pt-cell-active', 'true');
    await expect(resolved1).toHaveAttribute('data-pt-col-key', 'name');
    await expect(resolved1).toHaveAttribute('aria-colindex', '2');
    await expect(resolved1).toHaveText('Item 1');
    const row1 = resolved1.locator('xpath=ancestor::*[@role="row"][1]');
    await expect(row1).toHaveAttribute('aria-rowindex', '2');

    // Navigate deep into virtualized rows via PageDown until reaching row index >= 75
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('PageDown');
    }
    const activeIdMid = await grid.getAttribute('aria-activedescendant');
    expect(activeIdMid).toBeTruthy();
    expect(activeIdMid).not.toBe(activeId1);

    const resolvedMid = page.locator(`[id="${activeIdMid}"]`);
    await expect(resolvedMid).toHaveAttribute('data-pt-cell-active', 'true');
    await expect(resolvedMid).toHaveAttribute('data-pt-col-key', 'name');
    const rowMid = resolvedMid.locator('xpath=ancestor::*[@role="row"][1]');
    const midAriaRow = Number(await rowMid.getAttribute('aria-rowindex'));
    expect(midAriaRow).toBeGreaterThanOrEqual(70);
    await expect(resolvedMid).toHaveText(`Item ${midAriaRow - 1}`);

    // Return to top, sort Score descending twice (asc -> desc), and re-navigate
    await page.keyboard.press('Home');
    const scoreHeader = page.locator('#tb38-host [role="columnheader"][data-pt-header-col-key="score"]');
    await scoreHeader.click();
    await scoreHeader.click();

    await grid.focus();
    await page.keyboard.press('Home');

    const activeIdSorted = await grid.getAttribute('aria-activedescendant');
    expect(activeIdSorted).toBeTruthy();
    const resolvedSorted = page.locator(`[id="${activeIdSorted}"]`);
    await expect(resolvedSorted).toHaveAttribute('data-pt-cell-active', 'true');
    await expect(resolvedSorted).toHaveText('Item 120');

    await page.evaluate(() => document.getElementById('tb38-host')?.remove());
    expect(errors).toEqual([]);
  });

  test('TB39: grid keyboard shortcuts do not hijack header buttons, filter inputs, or nested detail subgrids', async ({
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
      host.id = 'tb39-host';
      host.style.cssText = 'position:fixed;inset:0;width:760px;height:420px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const rows = [
        {
          id: 'P-1',
          name: 'Parent One',
          notes: 'Original parent note',
          items: [{ id: 'C-1', item: 'Child One', qty: 5 }],
        },
        {
          id: 'P-2',
          name: 'Parent Two',
          notes: 'Second parent note',
          items: [{ id: 'C-2', item: 'Child Two', qty: 9 }],
        },
      ];

      const table = new PallattuTable(host, {
        rows,
        rowKey: 'id',
        editable: true,
        sortable: true,
        headerMenus: true,
        columnFilters: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 90, sortable: true },
          { key: 'name', label: 'Name', width: 180, sortable: true, editable: true },
          { key: 'notes', label: 'Notes', width: 220, editable: true },
        ],
        detailTable: {
          rowsField: 'items',
          height: 150,
          columns: [
            { key: 'item', label: 'Child Item', width: 180, editable: true },
            { key: 'qty', label: 'Qty', width: 100, editable: true, editor: 'number' },
          ],
          tableOptions: { editable: true, searchable: false, exportable: false },
        },
      });
      (window as unknown as { __tb39?: unknown }).__tb39 = table;
    });

    const parentGrid = page.locator('#tb39-host .pt-table-scroller[role="grid"]').first();
    await expect(parentGrid).toBeVisible();

    // 1. Pressing Enter on a column header menu button must NOT sort the column
    const menuBtn = page.locator('#tb39-host [data-pt-header-menu-btn="name"]');
    await menuBtn.focus();
    await page.keyboard.press('Enter');
    const sortsAfterMenuKey = await page.evaluate(
      () => ((window as unknown as { __tb39: { getState: () => { sorts: unknown[] } } }).__tb39.getState().sorts.length)
    );
    expect(sortsAfterMenuKey).toBe(0);
    await page.keyboard.press('Escape');

    // 2. Pressing navigation/edit keys inside inline filter input must NOT trigger grid navigation or editing
    const nameFilterInput = page.locator('#tb39-host .pt-table-filter-row input').nth(1);
    await nameFilterInput.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Delete');
    await page.keyboard.press(' ');
    expect(await parentGrid.getAttribute('aria-activedescendant')).toBeNull();
    expect(await page.locator('#tb39-host [data-pt-row-key] > div[role="gridcell"] input').count()).toBe(0);

    // Focus parent first row cleanly, then expand detail row for P-1
    await parentGrid.focus();
    await page.keyboard.press('ArrowDown');
    const activeParentIdBeforeDetail = await parentGrid.getAttribute('aria-activedescendant');
    expect(activeParentIdBeforeDetail).toBeTruthy();

    const expandBtn = page.locator('#tb39-host [data-pt-detail-toggle="P-1"]');
    await expandBtn.click();

    const childGrid = page.locator('#tb39-host [data-pt-detail-table="P-1"] .pt-table-scroller[role="grid"]');
    await expect(childGrid).toBeVisible();
    await childGrid.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('F2');

    // Editor must mount inside the child subgrid, not in the parent row
    const childEditor = page.locator('#tb39-host [data-pt-detail-table="P-1"] input[aria-label="Edit Qty"]');
    await expect(childEditor).toBeVisible();
    const parentEditorCount = await page.locator('#tb39-host [data-pt-row-key="P-1"] > div[role="gridcell"] input').count();
    expect(parentEditorCount).toBe(0);

    await page.evaluate(() => {
      document.getElementById('tb39-host')?.remove();
      delete (window as unknown as { __tb39?: unknown }).__tb39;
    });
    expect(errors).toEqual([]);
  });
});
