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

  test('TB40: startCellEdit and startRowEdit validate visible targets and scroll off-screen targets into view', async ({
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
      host.id = 'tb40-host';
      host.style.cssText = 'position:fixed;inset:0;width:460px;height:260px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const cols = Array.from({ length: 12 }, (_, idx) => ({
        key: `col${idx + 1}`,
        label: `Col ${idx + 1}`,
        width: 110,
        editable: true,
        ...(idx === 1 ? { hidden: true } : {}),
      }));
      const rows = Array.from({ length: 120 }, (_, idx) => {
        const rec: Record<string, unknown> = { id: `R-${idx + 1}` };
        for (let c = 1; c <= 12; c++) rec[`col${c}`] = `R${idx + 1}-C${c}`;
        return rec;
      });

      const opts = {
        rows,
        rowKey: 'id',
        editable: true,
        searchable: false,
        exportable: false,
        overscan: 2,
        columns: cols,
      };
      const table = new PallattuTable(host, opts);
      (window as unknown as { __tb40?: unknown; __tb40Opts?: unknown }).__tb40 = table;
      (window as unknown as { __tb40Opts?: unknown }).__tb40Opts = opts;
    });

    const resultInvalid = await page.evaluate(() => {
      const t = (window as unknown as {
        __tb40: {
          startCellEdit: (rk: string, ck: string) => boolean;
          setSearchQuery: (q: string) => void;
          getRows: () => Array<Record<string, unknown>>;
        };
      }).__tb40;
      const hiddenAttempt = t.startCellEdit('R-1', 'col2');
      t.setSearchQuery('R10-');
      const filteredOutAttempt = t.startCellEdit('R-90', 'col10');
      t.setSearchQuery('');
      return { hiddenAttempt, filteredOutAttempt };
    });
    expect(resultInvalid.hiddenAttempt).toBe(false);
    expect(resultInvalid.filteredOutAttempt).toBe(false);
    expect(await page.locator('#tb40-host [data-pt-row-key] input').count()).toBe(0);

    // Programmatic edit on off-screen row R-90 and far column col10
    const startedOffscreen = await page.evaluate(() => {
      const t = (window as unknown as { __tb40: { startCellEdit: (rk: string, ck: string) => boolean } }).__tb40;
      return t.startCellEdit('R-90', 'col10');
    });
    expect(startedOffscreen).toBe(true);

    const scroller = page.locator('#tb40-host .pt-table-scroller');
    const scrollPos = await scroller.evaluate((el) => ({ top: el.scrollTop, left: el.scrollLeft }));
    expect(scrollPos.top).toBeGreaterThan(0);
    expect(scrollPos.left).toBeGreaterThan(0);

    const editor = page.locator('#tb40-host input[aria-label="Edit Col 10"]');
    await expect(editor).toBeVisible();
    await expect(editor).toBeFocused();
    await editor.fill('Updated 90');
    await editor.press('Enter');

    const updatedVal = await page.evaluate(() => {
      const t = (window as unknown as { __tb40: { getRows: () => Array<Record<string, unknown>> } }).__tb40;
      return t.getRows().find((r) => r.id === 'R-90')?.col10;
    });
    expect(updatedVal).toBe('Updated 90');

    // Row edit mode validation + reveal check
    const rowEditChecks = await page.evaluate(() => {
      const win = window as unknown as {
        __tb40: {
          update: (opts: Record<string, unknown>) => void;
          setSearchQuery: (q: string) => void;
          startRowEdit: (rk: string, ck?: string) => boolean;
        };
        __tb40Opts: Record<string, unknown>;
      };
      const t = win.__tb40;
      t.update({ ...win.__tb40Opts, editMode: 'row' });
      t.setSearchQuery('R1-');
      const filteredRow = t.startRowEdit('R-85', 'col9');
      t.setSearchQuery('');
      const hiddenCol = t.startRowEdit('R-85', 'col2');
      const validRow = t.startRowEdit('R-85', 'col9');
      return { filteredRow, hiddenCol, validRow };
    });
    expect(rowEditChecks).toEqual({ filteredRow: false, hiddenCol: false, validRow: true });
    await expect(page.locator('#tb40-host [data-pt-row-edit-bar]')).toBeVisible();
    await expect(page.locator('#tb40-host [data-pt-row-edit-field="col9"]')).toBeVisible();

    await page.evaluate(() => {
      document.getElementById('tb40-host')?.remove();
      delete (window as unknown as { __tb40?: unknown; __tb40Opts?: unknown }).__tb40;
      delete (window as unknown as { __tb40Opts?: unknown }).__tb40Opts;
    });
    expect(errors).toEqual([]);
  });

  test('TB41: Find reveals off-screen virtualized columns horizontally in LTR and RTL with pinned columns and keeps Find input focused', async ({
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
      const cols = Array.from({ length: 24 }, (_, idx) => ({
        key: `c${idx + 1}`,
        label: `Col ${idx + 1}`,
        width: 110,
        ...(idx === 0 ? { pinned: 'left' as const } : {}),
        ...(idx === 23 ? { pinned: 'right' as const } : {}),
      }));
      const rows = Array.from({ length: 60 }, (_, r) => {
        const rec: Record<string, unknown> = { id: `R-${r + 1}` };
        for (let c = 1; c <= 24; c++) {
          rec[`c${c}`] = r === 44 && c === 19 ? 'NEEDLE_FAR' : r === 44 && c === 21 ? 'NEEDLE_SECOND' : `v-${r}-${c}`;
        }
        return rec;
      });

      const hostLtr = document.createElement('div');
      hostLtr.id = 'tb41-ltr';
      hostLtr.style.cssText = 'position:fixed;left:0;top:0;width:540px;height:260px;background:#fff;z-index:10000;';
      document.body.appendChild(hostLtr);
      new PallattuTable(hostLtr, {
        rows,
        rowKey: 'id',
        selectable: true,
        rowDragReorder: true,
        findable: true,
        searchable: false,
        exportable: false,
        columns: cols,
      });

      const hostRtl = document.createElement('div');
      hostRtl.id = 'tb41-rtl';
      hostRtl.style.cssText = 'position:fixed;left:0;top:270px;width:540px;height:260px;background:#fff;z-index:10000;';
      document.body.appendChild(hostRtl);
      new PallattuTable(hostRtl, {
        rows,
        rowKey: 'id',
        dir: 'rtl',
        findable: true,
        searchable: false,
        exportable: false,
        columns: cols,
      });
    });

    // LTR check with virtualized columns, selectable checkbox, row drag handle, left & right pins
    const ltrHost = page.locator('#tb41-ltr');
    const ltrInput = ltrHost.locator('[data-pt-find-input="true"]');
    await ltrInput.focus();
    await ltrInput.fill('NEEDLE_');
    await expect(ltrInput).toBeFocused();
    await expect(ltrHost.locator('[data-pt-find-status="true"]')).toHaveText('1 of 2');

    const ltrActive = ltrHost.locator('[data-pt-find-active="true"]');
    await expect(ltrActive).toHaveText('NEEDLE_FAR');
    const ltrBoxes = await page.evaluate(() => {
      const scroller = document.querySelector('#tb41-ltr .pt-table-scroller')!;
      const cell = document.querySelector('#tb41-ltr [data-pt-find-active="true"]')!;
      const sRect = scroller.getBoundingClientRect();
      const cRect = cell.getBoundingClientRect();
      return {
        scrollLeft: scroller.scrollLeft,
        scrollTop: scroller.scrollTop,
        cellLeft: cRect.left,
        cellRight: cRect.right,
        scrollerLeft: sRect.left,
        scrollerRight: sRect.right,
      };
    });
    expect(ltrBoxes.scrollLeft).toBeGreaterThan(0);
    expect(ltrBoxes.scrollTop).toBeGreaterThan(0);
    expect(ltrBoxes.cellLeft).toBeGreaterThanOrEqual(ltrBoxes.scrollerLeft);
    expect(ltrBoxes.cellRight).toBeLessThanOrEqual(ltrBoxes.scrollerRight);

    // Pressing Enter keeps Find input focused and scrolls to the 2nd far column
    await ltrInput.press('Enter');
    await expect(ltrInput).toBeFocused();
    await expect(ltrHost.locator('[data-pt-find-status="true"]')).toHaveText('2 of 2');
    await expect(ltrHost.locator('[data-pt-find-active="true"]')).toHaveText('NEEDLE_SECOND');

    // RTL check
    const rtlHost = page.locator('#tb41-rtl');
    const rtlInput = rtlHost.locator('[data-pt-find-input="true"]');
    await rtlInput.focus();
    await rtlInput.fill('NEEDLE_');
    await expect(rtlInput).toBeFocused();
    await expect(rtlHost.locator('[data-pt-find-active="true"]')).toHaveText('NEEDLE_FAR');
    const rtlBoxes = await page.evaluate(() => {
      const scroller = document.querySelector('#tb41-rtl .pt-table-scroller')!;
      const cell = document.querySelector('#tb41-rtl [data-pt-find-active="true"]')!;
      const sRect = scroller.getBoundingClientRect();
      const cRect = cell.getBoundingClientRect();
      return {
        scrollLeft: scroller.scrollLeft,
        cellLeft: cRect.left,
        cellRight: cRect.right,
        scrollerLeft: sRect.left,
        scrollerRight: sRect.right,
      };
    });
    expect(Math.abs(rtlBoxes.scrollLeft)).toBeGreaterThan(0);
    expect(rtlBoxes.cellLeft).toBeGreaterThanOrEqual(rtlBoxes.scrollerLeft);
    expect(rtlBoxes.cellRight).toBeLessThanOrEqual(rtlBoxes.scrollerRight);

    await page.evaluate(() => {
      document.getElementById('tb41-ltr')?.remove();
      document.getElementById('tb41-rtl')?.remove();
    });
    expect(errors).toEqual([]);
  });

  test('TB42: Find status bar, highlights, and getFindState() stay synced across filter, edit, column hide, and row updates', async ({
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
      host.id = 'tb42-host';
      host.style.cssText = 'position:fixed;inset:0;width:640px;height:280px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const rows = [
        { id: '1', name: 'Alpha', tag: 'one' },
        { id: '2', name: 'Beta', tag: 'two' },
        { id: '3', name: 'Gamma', tag: 'three' },
      ];
      const opts = {
        rows,
        rowKey: 'id',
        editable: true,
        findable: true,
        searchable: true,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 70 },
          { key: 'name', label: 'Name', width: 180, editable: true },
          { key: 'tag', label: 'Tag', width: 160, editable: true },
        ],
      };
      const table = new PallattuTable(host, opts);
      (window as unknown as { __tb42?: unknown; __tb42Opts?: unknown }).__tb42 = table;
      (window as unknown as { __tb42Opts?: unknown }).__tb42Opts = opts;
    });

    const host = page.locator('#tb42-host');
    const findInput = host.locator('[data-pt-find-input="true"]');
    const findStatus = host.locator('[data-pt-find-status="true"]');

    await findInput.fill('Gamma');
    await expect(findStatus).toHaveText('1 of 1');
    await expect(host.locator('[data-pt-find-match="true"]')).toHaveCount(1);

    // Filtering out Gamma must immediately synchronize status text, highlights, and getFindState()
    await page.evaluate(() => {
      (window as unknown as { __tb42: { setSearchQuery: (q: string) => void } }).__tb42.setSearchQuery('Alpha');
    });
    await expect(findStatus).toHaveText('No matches');
    await expect(host.locator('[data-pt-find-match="true"]')).toHaveCount(0);
    const filteredState = await page.evaluate(() =>
      (window as unknown as { __tb42: { getFindState: () => { query: string; matchCount: number; activeIndex: number } } })
        .__tb42.getFindState()
    );
    expect(filteredState).toEqual({ query: 'gamma', matchCount: 0, activeIndex: -1 });

    // Clearing filter restores the match and status immediately
    await page.evaluate(() => {
      (window as unknown as { __tb42: { setSearchQuery: (q: string) => void } }).__tb42.setSearchQuery('');
    });
    await expect(findStatus).toHaveText('1 of 1');
    await expect(host.locator('[data-pt-find-match="true"]')).toHaveCount(1);

    // Editing another row to also contain 'Gamma' via startCellEdit updates count cleanly to 1 of 2
    await page.evaluate(() => {
      (window as unknown as { __tb42: { startCellEdit: (rk: string, ck: string) => boolean } }).__tb42.startCellEdit(
        '1',
        'name'
      );
    });
    const editor = host.locator('input[aria-label="Edit Name"]');
    await editor.fill('Alpha Gamma');
    await editor.press('Enter');

    await expect(findStatus).toHaveText('2 of 2');
    await expect(host.locator('[data-pt-find-match="true"]')).toHaveCount(2);

    // Data update replacing rows refreshes Find state and announcement immediately
    await page.evaluate(() => {
      const win = window as unknown as {
        __tb42: { update: (o: Record<string, unknown>) => void };
        __tb42Opts: Record<string, unknown>;
      };
      win.__tb42.update({
        ...win.__tb42Opts,
        rows: [
          { id: '1', name: 'Delta', tag: 'one' },
          { id: '2', name: 'Epsilon', tag: 'two' },
        ],
      });
    });
    await expect(findStatus).toHaveText('No matches');
    await expect(host.locator('[data-pt-find-match="true"]')).toHaveCount(0);

    await page.evaluate(() => {
      document.getElementById('tb42-host')?.remove();
      delete (window as unknown as { __tb42?: unknown; __tb42Opts?: unknown }).__tb42;
      delete (window as unknown as { __tb42Opts?: unknown }).__tb42Opts;
    });
    expect(errors).toEqual([]);
  });

  test('TB43: local Find searches across paginated result pages and navigates pages while remote Find stays loaded-only', async ({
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

      const localHost = document.createElement('div');
      localHost.id = 'tb43-local';
      localHost.style.cssText = 'position:fixed;left:0;top:0;width:640px;height:250px;background:#fff;z-index:10000;';
      document.body.appendChild(localHost);

      const localTable = new PallattuTable(localHost, {
        rows: [
          { id: '1', name: 'Alpha item' },
          { id: '2', name: 'Beta item' },
          { id: '3', name: 'Gamma item' },
        ],
        rowKey: 'id',
        pagination: { pageSize: 1 },
        findable: true,
        searchable: false,
        exportable: false,
        columns: [{ key: 'name', label: 'Name', width: 240 }],
      });

      const remoteHost = document.createElement('div');
      remoteHost.id = 'tb43-remote';
      remoteHost.style.cssText = 'position:fixed;left:0;top:260px;width:640px;height:250px;background:#fff;z-index:10000;';
      document.body.appendChild(remoteHost);

      const allRemoteRows = Array.from({ length: 60 }, (_, idx) => ({
        id: `R-${idx + 1}`,
        name: idx === 55 ? 'Remote Unloaded Needle' : `Remote ${idx + 1}`,
      }));

      let remoteCalls = 0;
      new PallattuTable(remoteHost, {
        rowKey: 'id',
        findable: true,
        searchable: false,
        exportable: false,
        columns: [{ key: 'name', label: 'Name', width: 240 }],
        remoteRowSource: {
          blockSize: 10,
          getRows: async ({ startRow, endRow }) => {
            remoteCalls += 1;
            return {
              rows: allRemoteRows.slice(startRow, Math.min(endRow, allRemoteRows.length)),
              totalRows: allRemoteRows.length,
            };
          },
        },
      });
      (window as unknown as { __tb43Local?: unknown; __tb43RemoteCalls?: () => number }).__tb43Local = localTable;
      (window as unknown as { __tb43RemoteCalls?: () => number }).__tb43RemoteCalls = () => remoteCalls;
    });

    const localHost = page.locator('#tb43-local');
    const localInput = localHost.locator('[data-pt-find-input="true"]');
    const localStatus = localHost.locator('[data-pt-find-status="true"]');

    // From page 1, finding Gamma jumps straight to page 3 and keeps Find input focused
    await localInput.focus();
    await localInput.fill('Gamma');
    await expect(localStatus).toHaveText('1 of 1');
    await expect(localHost.locator('[data-pt-find-active="true"]')).toHaveText('Gamma item');
    await expect(localInput).toBeFocused();
    const pageOnGamma = await page.evaluate(() =>
      (window as unknown as { __tb43Local: { getPaginationInfo: () => { page: number } } }).__tb43Local.getPaginationInfo()
    );
    expect(pageOnGamma.page).toBe(2);

    // Stepping multi-page matches ('item') traverses pages 1 -> 2 -> 3
    await page.evaluate(() => {
      (window as unknown as { __tb43Local: { setPage: (p: number) => void } }).__tb43Local.setPage(0);
    });
    await localInput.fill('item');
    await expect(localStatus).toHaveText('1 of 3');
    await expect(localHost.locator('[data-pt-find-active="true"]')).toHaveText('Alpha item');

    await localInput.press('Enter');
    await expect(localStatus).toHaveText('2 of 3');
    await expect(localHost.locator('[data-pt-find-active="true"]')).toHaveText('Beta item');

    await localInput.press('Enter');
    await expect(localStatus).toHaveText('3 of 3');
    await expect(localHost.locator('[data-pt-find-active="true"]')).toHaveText('Gamma item');

    // Remote loaded-only boundary: unloaded row 56 is not matched without loading block
    const remoteHost = page.locator('#tb43-remote');
    await expect(remoteHost.locator('[data-pt-row-key="R-1"]')).toBeVisible();
    const remoteCallsBefore = await page.evaluate(() =>
      (window as unknown as { __tb43RemoteCalls: () => number }).__tb43RemoteCalls()
    );
    const remoteInput = remoteHost.locator('[data-pt-find-input="true"]');
    await remoteInput.fill('Remote Unloaded Needle');
    await expect(remoteHost.locator('[data-pt-find-status="true"]')).toHaveText('No matches');
    const remoteCallsAfter = await page.evaluate(() =>
      (window as unknown as { __tb43RemoteCalls: () => number }).__tb43RemoteCalls()
    );
    expect(remoteCallsAfter).toBe(remoteCallsBefore);

    await page.evaluate(() => {
      document.getElementById('tb43-local')?.remove();
      document.getElementById('tb43-remote')?.remove();
      delete (window as unknown as { __tb43Local?: unknown; __tb43RemoteCalls?: unknown }).__tb43Local;
      delete (window as unknown as { __tb43RemoteCalls?: unknown }).__tb43RemoteCalls;
    });
    expect(errors).toEqual([]);
  });

  test('TB44: pivot cell selection, copy, summary, range data, and Find use pivot identities while staying read-only', async ({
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
      host.id = 'tb44-host';
      host.style.cssText = 'position:fixed;inset:0;width:680px;height:320px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rows: [
          { id: 'r1', region: 'EMEA', amount: 10 },
          { id: 'r2', region: 'EMEA', amount: 20 },
          { id: 'r3', region: 'NA', amount: 30 },
        ],
        rowKey: 'id',
        editable: true,
        pivotable: true,
        findable: true,
        statusBar: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 70 },
          { key: 'region', label: 'Region', width: 140 },
          { key: 'amount', label: 'Amount', width: 120, type: 'number', editable: true },
        ],
        pivot: {
          enabled: true,
          rowFields: ['region'],
          columnFields: [],
          values: [{ field: 'amount', aggFunc: 'avg' }],
        },
      });
      (window as unknown as { __tb44?: unknown }).__tb44 = table;
    });

    const host = page.locator('#tb44-host');
    const emeaCell = host.locator('[role="gridcell"]', { hasText: '15' }).first();
    await expect(emeaCell).toBeVisible();
    await emeaCell.click();

    const selectionRes = await page.evaluate(async () => {
      const t = (window as unknown as {
        __tb44: {
          copySelectionToTsv: () => string;
          getSelectionSummary: () => { cellCount: number; numericCount: number; sum: number | null; avg: number | null };
          getSelectedRangeData: () => { rows: Array<Record<string, unknown>> };
          pasteTsv: (txt: string) => Promise<{ applied: number }>;
          clearSelectedCells: () => Promise<boolean>;
          fillDown: () => Promise<boolean>;
        };
      }).__tb44;
      return {
        tsv: t.copySelectionToTsv(),
        summary: t.getSelectionSummary(),
        rangeData: t.getSelectedRangeData(),
        pasteRes: await t.pasteTsv('999'),
        clearRes: await t.clearSelectedCells(),
        fillRes: await t.fillDown(),
      };
    });

    expect(selectionRes.tsv).toBe('15');
    expect(selectionRes.summary.cellCount).toBe(1);
    expect(selectionRes.summary.numericCount).toBe(1);
    expect(selectionRes.summary.sum).toBe(15);
    expect(selectionRes.summary.avg).toBe(15);
    expect(Object.values(selectionRes.rangeData.rows[0]!)).toContain(15);
    expect(selectionRes.pasteRes.applied).toBe(0);
    expect(selectionRes.clearRes).toBe(false);
    expect(selectionRes.fillRes).toBe(false);

    // No fill handle or inline editor opens on pivot cells
    expect(await host.locator('[data-pt-fill-handle]').count()).toBe(0);
    await page.keyboard.press('F2');
    expect(await host.locator('[data-pt-row-key] input').count()).toBe(0);

    // Find highlights rendered pivot key cleanly
    const findInput = host.locator('[data-pt-find-input="true"]');
    await findInput.fill('15');
    await expect(host.locator('[data-pt-find-status="true"]')).toHaveText('1 of 1');
    await expect(host.locator('[data-pt-find-active="true"]')).toHaveText('15');

    await page.evaluate(() => {
      document.getElementById('tb44-host')?.remove();
      delete (window as unknown as { __tb44?: unknown }).__tb44;
    });
    expect(errors).toEqual([]);
  });

  test('TB45: pivot dimension formatter uses source row context and outputs single-formatted labels in grid, CSV, and print HTML', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const exports = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb45-host';
      host.style.cssText = 'position:fixed;inset:0;width:680px;height:280px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rows: [
          { id: 'ID-7', region: 'EMEA', amount: 40 },
          { id: 'ID-7', region: 'EMEA', amount: 60 },
        ],
        rowKey: 'id',
        pivotable: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80 },
          {
            key: 'region',
            label: 'Region',
            width: 180,
            format: (v, row) => `${String((row as { id?: string }).id ?? 'MISSING')}:${String(v)}`,
          },
          { key: 'amount', label: 'Amount', width: 120, type: 'number' },
        ],
        pivot: {
          enabled: true,
          rowFields: ['region'],
          columnFields: [],
          values: [{ field: 'amount', aggFunc: 'sum' }],
        },
      });

      const dimCellText = host.querySelector('[role="gridcell"][data-pt-col-key="region"]')?.textContent ?? '';
      const csv = table.exportCsv();
      const printHtml = table.buildPrintHtml('Pivot');
      document.getElementById('tb45-host')?.remove();
      return { dimCellText, csv, printHtml };
    });

    expect(exports.dimCellText).toBe('ID-7:EMEA');
    expect(exports.csv).toContain('ID-7:EMEA');
    expect(exports.csv).not.toContain('MISSING');
    expect(exports.csv).not.toContain('ID-7:ID-7');
    expect(exports.printHtml).toContain('ID-7:EMEA');
    expect(exports.printHtml).not.toContain('MISSING');
    expect(exports.printHtml).not.toContain('ID-7:ID-7');
    expect(errors).toEqual([]);
  });

  test('TB46: setColumns refreshes aria-colcount, header/spacer widths, and autoRowHeight layout when adding or removing wrapped columns', async ({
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
      host.id = 'tb46-host';
      host.style.cssText = 'position:fixed;inset:0;width:520px;height:300px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rows: [
          {
            id: '1',
            name: 'Short',
            status: 'Active',
            notes: 'This is a long wrapped note intended to expand row height when wrapped column is shown in autoRowHeight mode.',
          },
        ],
        rowKey: 'id',
        selectable: true,
        autoRowHeight: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 90 },
          { key: 'name', label: 'Name', width: 150 },
          { key: 'status', label: 'Status', width: 140 },
        ],
      });
      (window as unknown as { __tb46?: unknown }).__tb46 = table;
    });

    const host = page.locator('#tb46-host');
    const grid = host.locator('.pt-table-scroller[role="grid"]');
    await expect(grid).toHaveAttribute('aria-colcount', '4');
    await expect(host.locator('.pt-table-header [role="columnheader"]')).toHaveCount(4);

    // Reduce 3 columns to 1 -> 2 headers (select + 1 col) and aria-colcount = 2
    await page.evaluate(() => {
      (window as unknown as { __tb46: { setColumns: (cols: unknown[]) => void } }).__tb46.setColumns([
        { key: 'id', label: 'ID', width: 120 },
      ]);
    });
    await expect(host.locator('.pt-table-header [role="columnheader"]')).toHaveCount(2);
    await expect(grid).toHaveAttribute('aria-colcount', '2');
    const singleHeight = await host.locator('[data-pt-row-key="1"]').evaluate((el) => el.getBoundingClientRect().height);

    // Add a wrapped column -> aria-colcount becomes 3 and autoRowHeight expands row height
    await page.evaluate(() => {
      (window as unknown as { __tb46: { setColumns: (cols: unknown[]) => void } }).__tb46.setColumns([
        { key: 'id', label: 'ID', width: 120 },
        { key: 'notes', label: 'Notes', width: 140, wrapText: true },
      ]);
    });
    await expect(host.locator('.pt-table-header [role="columnheader"]')).toHaveCount(3);
    await expect(grid).toHaveAttribute('aria-colcount', '3');
    const wrappedHeight = await host.locator('[data-pt-row-key="1"]').evaluate((el) => el.getBoundingClientRect().height);
    expect(wrappedHeight).toBeGreaterThan(singleHeight);

    // Remove wrapped column -> row height shrinks back and aria-colcount returns to 2
    await page.evaluate(() => {
      (window as unknown as { __tb46: { setColumns: (cols: unknown[]) => void } }).__tb46.setColumns([
        { key: 'id', label: 'ID', width: 120 },
      ]);
    });
    await expect(grid).toHaveAttribute('aria-colcount', '2');
    const restoredHeight = await host.locator('[data-pt-row-key="1"]').evaluate((el) => el.getBoundingClientRect().height);
    expect(restoredHeight).toBe(singleHeight);

    await page.evaluate(() => {
      document.getElementById('tb46-host')?.remove();
      delete (window as unknown as { __tb46?: unknown }).__tb46;
    });
    expect(errors).toEqual([]);
  });

  test('TB47: fitColumnsToViewport reserves selection and drag handle widths with pins and RTL without overflow', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const overflowRes = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');

      const hostLtr = document.createElement('div');
      hostLtr.id = 'tb47-ltr';
      hostLtr.style.cssText = 'position:fixed;left:0;top:0;width:848px;height:220px;background:#fff;z-index:10000;';
      document.body.appendChild(hostLtr);
      const tLtr = new PallattuTable(hostLtr, {
        rows: [{ id: '1', pinCol: 'P', a: 'Alpha', b: 'Beta', c: 'Gamma' }],
        rowKey: 'id',
        selectable: true,
        rowDragReorder: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'pinCol', label: 'Pin', width: 120, pinned: 'left' },
          { key: 'a', label: 'A', flex: 1, minWidth: 80 },
          { key: 'b', label: 'B', flex: 1, minWidth: 80 },
          { key: 'c', label: 'C', flex: 1, minWidth: 80 },
        ],
      });
      tLtr.fitColumnsToViewport();

      const hostRtl = document.createElement('div');
      hostRtl.id = 'tb47-rtl';
      hostRtl.style.cssText = 'position:fixed;left:0;top:230px;width:848px;height:220px;background:#fff;z-index:10000;';
      document.body.appendChild(hostRtl);
      const tRtl = new PallattuTable(hostRtl, {
        rows: [{ id: '1', pinCol: 'P', a: 'Alpha', b: 'Beta', c: 'Gamma' }],
        rowKey: 'id',
        dir: 'rtl',
        selectable: true,
        rowDragReorder: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'pinCol', label: 'Pin', width: 120, pinned: 'left' },
          { key: 'a', label: 'A', flex: 1, minWidth: 80 },
          { key: 'b', label: 'B', flex: 1, minWidth: 80 },
          { key: 'c', label: 'C', flex: 1, minWidth: 80 },
        ],
      });
      tRtl.fitColumnsToViewport();

      const ltrScroller = hostLtr.querySelector('.pt-table-scroller')!;
      const rtlScroller = hostRtl.querySelector('.pt-table-scroller')!;
      const result = {
        ltrScrollW: ltrScroller.scrollWidth,
        ltrClientW: ltrScroller.clientWidth,
        rtlScrollW: rtlScroller.scrollWidth,
        rtlClientW: rtlScroller.clientWidth,
      };
      hostLtr.remove();
      hostRtl.remove();
      return result;
    });

    expect(overflowRes.ltrScrollW).toBeLessThanOrEqual(overflowRes.ltrClientW);
    expect(overflowRes.rtlScrollW).toBeLessThanOrEqual(overflowRes.rtlClientW);
    expect(errors).toEqual([]);
  });

  test('TB48: fillDown resolves valueGetter/valueSetter columns without raw matching property and supports undo/redo', async ({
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
      host.id = 'tb48-host';
      host.style.cssText = 'position:fixed;inset:0;width:620px;height:260px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rows: [
          { id: '1', meta: { val: 42 } },
          { id: '2', meta: { val: 7 } },
          { id: '3', meta: { val: 9 } },
        ],
        rowKey: 'id',
        editable: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 80 },
          {
            key: 'derivedVal',
            label: 'Derived',
            width: 140,
            editable: true,
            valueGetter: (r) => (r.meta as { val: number }).val,
            valueSetter: (r, next) => ({
              ...r,
              meta: { ...(r.meta as { val: number }), val: Number(next) },
            }),
          },
        ],
      });
      (window as unknown as { __tb48?: unknown }).__tb48 = table;
    });

    const host = page.locator('#tb48-host');
    const derivedRes = await page.evaluate(async () => {
      const t = (window as unknown as {
        __tb48: {
          setCellRange: (a: { rowKey: string; columnKey: string }, b: { rowKey: string; columnKey: string }) => void;
          fillDown: () => Promise<boolean>;
          undoEdit: () => Promise<boolean>;
          redoEdit: () => Promise<boolean>;
          getRows: () => Array<{ id: string; meta: { val: number }; derivedVal?: unknown }>;
        };
      }).__tb48;
      t.setCellRange({ rowKey: '1', columnKey: 'derivedVal' }, { rowKey: '3', columnKey: 'derivedVal' });
      const filled = await t.fillDown();
      const afterFill = t.getRows().map((r) => ({ val: r.meta.val, hasRaw: 'derivedVal' in r }));
      const undone = await t.undoEdit();
      const afterUndo = t.getRows().map((r) => r.meta.val);
      const redone = await t.redoEdit();
      const afterRedo = t.getRows().map((r) => r.meta.val);
      return { filled, afterFill, undone, afterUndo, redone, afterRedo };
    });

    expect(derivedRes.filled).toBe(true);
    expect(derivedRes.afterFill).toEqual([
      { val: 42, hasRaw: false },
      { val: 42, hasRaw: false },
      { val: 42, hasRaw: false },
    ]);
    await expect(host.locator('[data-pt-row-key="3"] [data-pt-col-key="derivedVal"]')).toHaveText('42');
    expect(derivedRes.undone).toBe(true);
    expect(derivedRes.afterUndo).toEqual([42, 7, 9]);
    expect(derivedRes.redone).toBe(true);
    expect(derivedRes.afterRedo).toEqual([42, 42, 42]);

    await page.evaluate(() => {
      document.getElementById('tb48-host')?.remove();
      delete (window as unknown as { __tb48?: unknown }).__tb48;
    });
    expect(errors).toEqual([]);
  });

  test('TB49: colliding rowKey and columnKey pairs stay independent in selection, drafts, Find, and flash', async ({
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
      host.id = 'tb49-host';
      host.style.cssText = 'position:fixed;inset:0;width:620px;height:260px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rows: [
          { id: 'a::b', c: 'LeftTarget', 'b::c': 'Other1' },
          { id: 'a', c: 'Other2', 'b::c': 'RightTarget' },
        ],
        rowKey: 'id',
        editable: true,
        editMode: 'batch',
        findable: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 90 },
          { key: 'c', label: 'c', width: 150, editable: true },
          { key: 'b::c', label: 'b::c', width: 150, editable: true },
        ],
      });
      (window as unknown as { __tb49?: unknown }).__tb49 = table;
    });

    const host = page.locator('#tb49-host');
    const ops = await page.evaluate(() => {
      const t = (window as unknown as {
        __tb49: {
          setCellRanges: (ranges: Array<{ start: { rowKey: string; columnKey: string }; end: { rowKey: string; columnKey: string } }>) => void;
          getSelectedCellRange: () => Array<{ rowKey: string; columnKey: string }>;
          copySelectionToTsv: () => string;
          flashCells: (cells: Array<{ rowKey: string; columnKey: string; direction: 'up' }>, ms?: number) => void;
        };
      }).__tb49;
      t.setCellRanges([
        { start: { rowKey: 'a::b', columnKey: 'c' }, end: { rowKey: 'a::b', columnKey: 'c' } },
        { start: { rowKey: 'a', columnKey: 'b::c' }, end: { rowKey: 'a', columnKey: 'b::c' } },
      ]);
      const selected = t.getSelectedCellRange();
      const copied = t.copySelectionToTsv();
      t.flashCells([{ rowKey: 'a::b', columnKey: 'c', direction: 'up' }], 5000);
      return { selected, copied };
    });

    expect(ops.selected).toEqual([
      { rowKey: 'a::b', columnKey: 'c' },
      { rowKey: 'a', columnKey: 'b::c' },
    ]);
    expect(ops.copied).toContain('LeftTarget');
    expect(ops.copied).toContain('RightTarget');
    await expect(host.locator('[data-pt-cell-in-range="true"]')).toHaveCount(2);
    await expect(host.locator('[data-pt-cell-flash="up"]')).toHaveCount(1);
    await expect(host.locator('[data-pt-row-key="a::b"] [data-pt-col-key="c"]')).toHaveAttribute('data-pt-cell-flash', 'up');

    // Editing cell ('a::b', 'c') marks only that cell dirty
    const editOk = await page.evaluate(() =>
      (window as unknown as { __tb49: { startCellEdit: (rk: string, ck: string) => boolean } }).__tb49.startCellEdit(
        'a::b',
        'c'
      )
    );
    expect(editOk).toBe(true);
    const editor = host.locator('input[aria-label="Edit c"]');
    await editor.fill('BatchA');
    await editor.press('Enter');

    await expect(host.locator('[data-pt-cell-draft="true"]')).toHaveCount(1);
    await expect(host.locator('[data-pt-row-key="a::b"] [data-pt-col-key="c"]')).toHaveAttribute('data-pt-cell-draft', 'true');

    // Find highlights only ('a', 'b::c')
    await host.locator('[data-pt-find-input="true"]').fill('RightTarget');
    await expect(host.locator('[data-pt-find-active="true"]')).toHaveCount(1);
    await expect(host.locator('[data-pt-row-key="a"] [data-pt-col-key="b::c"]')).toHaveAttribute(
      'data-pt-find-active',
      'true'
    );

    await page.evaluate(() => {
      document.getElementById('tb49-host')?.remove();
      delete (window as unknown as { __tb49?: unknown }).__tb49;
    });
    expect(errors).toEqual([]);
  });

  test('TB50: batch draft save handles row keys named constructor and toString through acceptance, rejection, and retry', async ({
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
      host.id = 'tb50-host';
      host.style.cssText = 'position:fixed;inset:0;width:620px;height:260px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      let failFirst = true;
      const table = new PallattuTable(host, {
        rows: [
          { id: 'constructor', name: 'Ctor Row' },
          { id: 'toString', name: 'ToString Row' },
        ],
        rowKey: 'id',
        editable: true,
        editMode: 'batch',
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 120 },
          { key: 'name', label: 'Name', width: 200, editable: true },
        ],
        onSaveDrafts: async () => {
          if (failFirst) {
            failFirst = false;
            return { rejectedRows: { constructor: 'Version conflict' } };
          }
          return { rejectedRows: {} };
        },
      });
      (window as unknown as { __tb50?: unknown }).__tb50 = table;
    });

    const host = page.locator('#tb50-host');

    // Stage edits on both 'constructor' and 'toString'
    await page.evaluate(() => {
      const t = (window as unknown as { __tb50: { startCellEdit: (rk: string, ck: string) => boolean } }).__tb50;
      t.startCellEdit('constructor', 'name');
    });
    const ed1 = host.locator('input[aria-label="Edit Name"]');
    await ed1.fill('Ctor Updated');
    await ed1.press('Enter');

    await page.evaluate(() => {
      const t = (window as unknown as { __tb50: { startCellEdit: (rk: string, ck: string) => boolean } }).__tb50;
      t.startCellEdit('toString', 'name');
    });
    const ed2 = host.locator('input[aria-label="Edit Name"]');
    await ed2.fill('ToString Updated');
    await ed2.press('Enter');

    // First save accepts toString and rejects constructor with error message
    const res1 = await page.evaluate(() =>
      (window as unknown as {
        __tb50: { saveDrafts: () => Promise<{ savedRowKeys: string[]; rejectedRows: Record<string, string> }> };
      }).__tb50.saveDrafts()
    );
    expect(res1.savedRowKeys).toEqual(['toString']);
    expect(res1.rejectedRows.constructor).toBe('Version conflict');
    await expect(host.locator('[data-pt-row-key="toString"] [data-pt-col-key="name"]')).toHaveText('ToString Updated');
    await expect(host.locator('[data-pt-row-key="constructor"] [data-pt-col-key="name"]')).toHaveAttribute(
      'data-pt-cell-draft',
      'true'
    );

    // Retry save succeeds cleanly when rejectedRows is empty {}
    const res2 = await page.evaluate(() =>
      (window as unknown as {
        __tb50: {
          saveDrafts: () => Promise<{ savedRowKeys: string[]; rejectedRows: Record<string, string> }>;
          hasDraftChanges: () => boolean;
        };
      }).__tb50.saveDrafts()
    );
    expect(res2.savedRowKeys).toEqual(['constructor']);
    expect(res2.rejectedRows).toEqual({});
    const remainingDrafts = await page.evaluate(() =>
      (window as unknown as { __tb50: { hasDraftChanges: () => boolean } }).__tb50.hasDraftChanges()
    );
    expect(remainingDrafts).toBe(false);
    await expect(host.locator('[data-pt-row-key="constructor"] [data-pt-col-key="name"]')).toHaveText('Ctor Updated');

    await page.evaluate(() => {
      document.getElementById('tb50-host')?.remove();
      delete (window as unknown as { __tb50?: unknown }).__tb50;
    });
    expect(errors).toEqual([]);
  });

  test('TB51: local transactions and setRows prune stale selection and focus once while preserving unloaded remote selections', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');

      const localHost = document.createElement('div');
      localHost.id = 'tb51-local';
      localHost.style.cssText = 'position:fixed;inset:0;width:620px;height:260px;background:#fff;z-index:10000;';
      document.body.appendChild(localHost);

      let selectionEvents = 0;
      const localTable = new PallattuTable(localHost, {
        rows: [
          { id: 'A', name: 'Alpha' },
          { id: 'B', name: 'Beta' },
        ],
        rowKey: 'id',
        selectable: true,
        searchable: false,
        exportable: false,
        columns: [
          { key: 'id', label: 'ID', width: 90 },
          { key: 'name', label: 'Name', width: 180 },
        ],
        onSelectionChange: () => {
          selectionEvents += 1;
        },
      });

      localTable.setSelectedRowKeys(['B']);
      selectionEvents = 0;
      localTable.applyTransaction({ remove: ['B'] });

      const afterTx = {
        selectedKeys: localTable.getSelectedRowKeys(),
        selectedRows: localTable.getSelectedRows(),
        events: selectionEvents,
      };

      localTable.scrollToRow('A');
      localTable.setState({ focusedRowKey: 'A' });
      localTable.setRows([{ id: 'C', name: 'Gamma' }]);
      const afterReplaceFocus = localTable.getState().focusedRowKey;

      // Remote selection retains unloaded key across refresh
      const remoteHost = document.createElement('div');
      remoteHost.id = 'tb51-remote';
      remoteHost.style.cssText = 'position:fixed;left:0;top:270px;width:620px;height:220px;background:#fff;z-index:10000;';
      document.body.appendChild(remoteHost);
      const remoteTable = new PallattuTable(remoteHost, {
        rowKey: 'id',
        selectable: true,
        searchable: false,
        exportable: false,
        columns: [{ key: 'name', label: 'Name', width: 200 }],
        remoteRowSource: {
          blockSize: 5,
          getRows: async ({ startRow, endRow }) => ({
            rows: Array.from({ length: Math.max(0, Math.min(20, endRow) - startRow) }, (_, i) => ({
              id: `R-${startRow + i}`,
              name: `Row ${startRow + i}`,
            })),
            totalRows: 20,
          }),
        },
      });
      await new Promise((r) => setTimeout(r, 40));
      remoteTable.setSelectedRowKeys(['R-18']);
      const remoteKeys = remoteTable.getSelectedRowKeys();

      localHost.remove();
      remoteHost.remove();
      return { afterTx, afterReplaceFocus, remoteKeys };
    });

    expect(res.afterTx).toEqual({ selectedKeys: [], selectedRows: [], events: 1 });
    expect(res.afterReplaceFocus).toBeNull();
    expect(res.remoteKeys).toEqual(['R-18']);
    expect(errors).toEqual([]);
  });

  test('TB52: isRowSelected checks local query membership, exclusions, and eligibility under selectAllMatching', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb52-host';
      host.style.cssText = 'position:fixed;left:0;top:0;width:620px;height:260px;background:#fff;z-index:9999;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rowKey: 'id',
        selectable: true,
        searchable: false,
        exportable: false,
        isRowSelectable: (row) => !row.locked,
        rows: [
          { id: 'A1', team: 'Alpha', locked: false },
          { id: 'A2', team: 'Alpha', locked: false },
          { id: 'A3', team: 'Alpha', locked: true },
          { id: 'B1', team: 'Beta', locked: false },
        ],
        columns: [{ key: 'team', label: 'Team', width: 200 }],
      });

      table.setColumnFilter('team', 'Alpha');
      table.selectAllMatching();

      // Exclude A2 interactively via its checkbox
      const a2Checkbox = host.querySelector<HTMLInputElement>('[data-pt-row-key="A2"] input[type="checkbox"]');
      if (!a2Checkbox) throw new Error('missing A2 checkbox');
      a2Checkbox.click();

      const descriptor = table.getSelectionDescriptor();
      const selectedIds = table.getSelectedRows().map((r) => r.id);
      const checks = {
        A1: table.isRowSelected('A1'),
        A2: table.isRowSelected('A2'),
        A3: table.isRowSelected('A3'),
        B1: table.isRowSelected('B1'),
        missing: table.isRowSelected('MISSING'),
      };

      host.remove();
      return { descriptorCount: descriptor.selectedCount, selectedIds, checks };
    });

    expect(res.descriptorCount).toBe(1);
    expect(res.selectedIds).toEqual(['A1']);
    expect(res.checks).toEqual({
      A1: true,
      A2: false,
      A3: false,
      B1: false,
      missing: false,
    });
    expect(errors).toEqual([]);
  });

  test('TB53: deleteRows resolves local allMatching selection with filter, exclusions, eligibility, and cancellation', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb53-host';
      host.style.cssText = 'position:fixed;left:0;top:0;width:620px;height:280px;background:#fff;z-index:9999;';
      document.body.appendChild(host);

      let allow = false;
      const calls: Array<{ ids: string[]; keys: string[] }> = [];
      const table = new PallattuTable(host, {
        rowKey: 'id',
        selectable: true,
        searchable: false,
        exportable: false,
        isRowSelectable: (row) => !row.locked,
        rows: [
          { id: 'A1', team: 'Alpha', locked: false },
          { id: 'A2', team: 'Alpha', locked: false },
          { id: 'A3', team: 'Alpha', locked: true },
          { id: 'A4', team: 'Alpha', locked: false },
          { id: 'B1', team: 'Beta', locked: false },
        ],
        columns: [
          { key: 'id', label: 'ID', width: 90 },
          { key: 'team', label: 'Team', width: 180 },
        ],
        onRowDelete: async (rows, keys) => {
          calls.push({ ids: rows.map((r) => String(r.id)), keys: [...keys] });
          return allow;
        },
      });

      table.setColumnFilter('team', 'Alpha');
      table.selectAllMatching();
      const a2Checkbox = host.querySelector<HTMLInputElement>('[data-pt-row-key="A2"] input[type="checkbox"]');
      if (!a2Checkbox) throw new Error('missing A2 checkbox');
      a2Checkbox.click();

      const cancelledCount = await table.deleteRows();
      const afterCancelSelected = table.getSelectedCount();
      const afterCancelDomIds = Array.from(host.querySelectorAll('[data-pt-row-key]'))
        .map((el) => el.getAttribute('data-pt-row-key'));

      allow = true;
      const deletedCount = await table.deleteRows();
      const afterDeleteSelected = table.getSelectedCount();
      const afterDeleteDescriptor = table.getSelectionDescriptor();
      const afterDeleteDomIds = Array.from(host.querySelectorAll('[data-pt-row-key]'))
        .map((el) => el.getAttribute('data-pt-row-key'));

      table.clearAllFilters();
      const allIds = Array.from(host.querySelectorAll('[data-pt-row-key]'))
        .map((el) => el.getAttribute('data-pt-row-key'));

      host.remove();
      return {
        calls,
        cancelledCount,
        afterCancelSelected,
        afterCancelDomIds,
        deletedCount,
        afterDeleteSelected,
        afterDeleteDescriptorMode: afterDeleteDescriptor.mode,
        afterDeleteDomIds,
        allIds,
      };
    });

    expect(res.calls).toEqual([
      { ids: ['A1', 'A4'], keys: ['A1', 'A4'] },
      { ids: ['A1', 'A4'], keys: ['A1', 'A4'] },
    ]);
    expect(res.cancelledCount).toBe(0);
    expect(res.afterCancelSelected).toBe(2);
    expect(res.afterCancelDomIds).toEqual(['A1', 'A2', 'A3', 'A4']);
    expect(res.deletedCount).toBe(2);
    expect(res.afterDeleteSelected).toBe(0);
    expect(res.afterDeleteDescriptorMode).toBe('explicit');
    expect(res.afterDeleteDomIds).toEqual(['A2', 'A3']);
    expect(res.allIds).toEqual(['A2', 'A3', 'B1']);
    expect(errors).toEqual([]);
  });

  test('TB54: getState, state/filter callbacks, and shared views return detached snapshots', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const { PallattuTable, mountTableAnalysisControls } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb54-host';
      host.style.cssText = 'position:fixed;left:0;top:0;width:620px;height:280px;background:#fff;z-index:9999;';
      const controlsHost = document.createElement('div');
      document.body.append(controlsHost, host);

      const stateCallbackFilters: string[][] = [];
      const listener1Seen: string[][] = [];
      const listener2Seen: string[][] = [];
      const filterCallbackValues: string[][] = [];

      const initialGroup = ['team'];
      const table = new PallattuTable(host, {
        rowKey: 'id',
        searchable: false,
        exportable: false,
        groupBy: initialGroup,
        rows: [
          { id: '1', team: 'Alpha', role: 'Eng' },
          { id: '2', team: 'Beta', role: 'Design' },
          { id: '3', team: 'Alpha', role: 'PM' },
        ],
        columns: [
          { key: 'id', label: 'ID', width: 90 },
          { key: 'team', label: 'Team', width: 150 },
          { key: 'role', label: 'Role', width: 150 },
        ],
        onStateChange: (snap) => {
          const f = snap.columnFilters.team;
          if (typeof f === 'object' && f.type === 'set') {
            stateCallbackFilters.push([...f.values].map(String));
            f.values.push('MUTATED_ON_STATE_CHANGE');
          }
          if (Array.isArray(snap.groupBy)) snap.groupBy.push('MUTATED_GROUP');
        },
        onFilterChange: (filters) => {
          const f = filters.team;
          if (typeof f === 'object' && f.type === 'set') {
            filterCallbackValues.push([...f.values].map(String));
            f.values.push('MUTATED_ON_FILTER_CHANGE');
          }
        },
      });
      initialGroup.push('MUTATED_CONSTRUCTOR_GROUP');

      table.subscribeState((snap) => {
        const f = snap.columnFilters.team;
        if (typeof f === 'object' && f.type === 'set') {
          listener1Seen.push([...f.values].map(String));
          f.values.push('MUTATED_IN_LISTENER_1');
        }
        if (Array.isArray(snap.groupBy)) snap.groupBy.push('MUTATED_LISTENER_1');
      });
      table.subscribeState((snap) => {
        const f = snap.columnFilters.team;
        if (typeof f === 'object' && f.type === 'set') {
          listener2Seen.push([...f.values].map(String));
        }
        if (Array.isArray(snap.groupBy)) {
          listener2Seen.push([...snap.groupBy]);
        }
      });

      const callerSetFilter = { type: 'set' as const, values: ['Alpha'] };
      table.setColumnFilter('team', callerSetFilter);
      callerSetFilter.values.push('Beta');

      // Mutate snapshot returned by getState()
      const snap = table.getState();
      if (typeof snap.columnFilters.team === 'object' && snap.columnFilters.team.type === 'set') {
        snap.columnFilters.team.values.push('Beta');
      }
      if (Array.isArray(snap.groupBy)) {
        snap.groupBy.push('role');
      }

      const stateAfterMutations = table.getState();
      const visibleRowKeys = Array.from(host.querySelectorAll('[data-pt-row-key]'))
        .map((el) => el.getAttribute('data-pt-row-key'));
      const callbacksBeforeViews = {
        stateCallbackFilters: [...stateCallbackFilters],
        listener1Seen: [...listener1Seen],
        listener2Seen: [...listener2Seen],
        filterCallbackValues: [...filterCallbackValues],
      };

      // Shared saved view stays isolated from mutations to table.getState()
      let savedViews = [{ name: 'AlphaOnly', state: table.getState() }];
      const cleanupControls = mountTableAnalysisControls(controlsHost, table, {
        load: () => savedViews,
        save: (v) => { savedViews = v; },
      });
      const select = controlsHost.querySelector('select');
      const openBtn = Array.from(controlsHost.querySelectorAll('button')).find((b) => /open/i.test(b.textContent ?? ''));
      table.clearAllFilters();
      table.setGroupBy(['role']);
      if (select && openBtn) {
        select.value = 'AlphaOnly';
        openBtn.click();
      }
      const restoredState = table.getState();

      cleanupControls();
      controlsHost.remove();
      host.remove();
      return {
        ...callbacksBeforeViews,
        stateAfterMutations,
        visibleRowKeys,
        restoredState,
      };
    });

    expect(res.stateCallbackFilters).toEqual([['Alpha']]);
    expect(res.listener1Seen).toEqual([['Alpha']]);
    expect(res.listener2Seen).toEqual([['Alpha'], ['team']]);
    expect(res.filterCallbackValues).toEqual([['Alpha']]);
    expect(res.stateAfterMutations.columnFilters.team).toEqual({ type: 'set', values: ['Alpha'] });
    expect(res.stateAfterMutations.groupBy).toEqual(['team']);
    expect(res.visibleRowKeys).toEqual(['1', '3']);
    expect(res.restoredState.columnFilters.team).toEqual({ type: 'set', values: ['Alpha'] });
    expect(res.restoredState.groupBy).toEqual(['team']);
    expect(errors).toEqual([]);
  });

  test('TB55: restores and sets columnOrder without duplicate entries in state, headers, or CSV export', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb55-host';
      host.style.cssText = 'position:fixed;left:0;top:0;width:620px;height:240px;background:#fff;z-index:9999;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rowKey: 'id',
        searchable: false,
        exportable: false,
        rows: [
          { id: '1', name: 'Alpha', v: 10 },
          { id: '2', name: 'Beta', v: 20 },
        ],
        columns: [
          { key: 'id', label: 'ID', width: 90 },
          { key: 'name', label: 'Name', width: 150 },
          { key: 'v', label: 'Value', width: 120 },
        ],
      });

      table.setState({ columnOrder: ['v', 'v', 'name', 'id', 'missing'] });
      const afterRestoreOrder = table.getState().columnOrder;
      const afterRestoreHeaders = Array.from(
        host.querySelectorAll('[role="columnheader"][data-pt-header-col-key]')
      ).map((el) => el.getAttribute('data-pt-header-col-key'));
      const csvHeaderAfterRestore = table.exportCsv().split(/\r?\n/)[0];

      table.setColumnOrder(['name', 'name', 'v']);
      const afterApiOrder = table.getState().columnOrder;
      const csvHeaderAfterApi = table.exportCsv().split(/\r?\n/)[0];

      host.remove();
      return {
        afterRestoreOrder,
        afterRestoreHeaders,
        csvHeaderAfterRestore,
        afterApiOrder,
        csvHeaderAfterApi,
      };
    });

    expect(res.afterRestoreOrder).toEqual(['v', 'name', 'id']);
    expect(res.afterRestoreHeaders).toEqual(['v', 'name', 'id']);
    expect(res.csvHeaderAfterRestore).toBe('Value,Name,ID');
    expect(res.afterApiOrder).toEqual(['name', 'v', 'id']);
    expect(res.csvHeaderAfterApi).toBe('Name,Value,ID');
    expect(errors).toEqual([]);
  });

  test('TB56: setState, named views, and state sync honor column locks and keep at least one column visible', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const {
        PallattuTable,
        createMemoryTableSyncHub,
        createTableStateSync,
        mountTableAnalysisControls,
      } = await import('/packages/table/src/index.ts');

      const host = document.createElement('div');
      host.id = 'tb56-host';
      host.style.cssText = 'position:fixed;left:0;top:0;width:640px;height:240px;background:#fff;z-index:9999;';
      const syncHost = document.createElement('div');
      syncHost.id = 'tb56-sync-host';
      syncHost.style.cssText = 'position:fixed;left:0;top:250px;width:640px;height:200px;background:#fff;z-index:9999;';
      const controlsHost = document.createElement('div');
      document.body.append(controlsHost, host, syncHost);

      const lockedColumns = [
        { key: 'id', label: 'ID', width: 80, pinned: 'left' as const, lockVisible: true, lockPinned: true, lockPosition: 'left' as const },
        { key: 'name', label: 'Name', width: 160 },
        { key: 'score', label: 'Score', width: 120, lockPosition: 'right' as const },
      ];
      const rows = [
        { id: '1', name: 'Alpha', score: 10 },
        { id: '2', name: 'Beta', score: 20 },
      ];

      const lockedTable = new PallattuTable(host, {
        rowKey: 'id',
        searchable: false,
        exportable: false,
        rows,
        columns: lockedColumns,
      });

      // Direct setState attempting to violate all locks
      lockedTable.setState({
        hiddenColumns: ['id', 'name', 'score'],
        pinnedColumns: { id: 'right', name: 'left' },
        columnOrder: ['score', 'name', 'id'],
      });
      const afterSetState = lockedTable.getState();
      const headersAfterSetState = Array.from(
        host.querySelectorAll('[role="columnheader"][data-pt-header-col-key]')
      ).map((el) => el.getAttribute('data-pt-header-col-key'));
      const idHeader = host.querySelector<HTMLElement>('[role="columnheader"][data-pt-header-col-key="id"]');
      const idPinnedLeftStyle = Boolean(idHeader?.style.insetInlineStart);

      // Reset to visible and restore a hostile named view
      lockedTable.setState({ hiddenColumns: [] });
      let views = [
        {
          name: 'HostileView',
          state: {
            ...lockedTable.getState(),
            hiddenColumns: ['id', 'score'],
            pinnedColumns: { id: 'right' as const },
            columnOrder: ['score', 'id', 'name'],
          },
        },
      ];
      const cleanupControls = mountTableAnalysisControls(controlsHost, lockedTable, {
        load: () => views,
        save: (v) => { views = v; },
      });
      const select = controlsHost.querySelector('select');
      const openBtn = Array.from(controlsHost.querySelectorAll('button')).find((b) => /open/i.test(b.textContent ?? ''));
      if (select && openBtn) {
        select.value = 'HostileView';
        openBtn.click();
      }
      const afterViewRestore = lockedTable.getState();

      // Synchronized patch from an unlocked peer table respects locks on lockedTable
      const unlockedPeer = new PallattuTable(syncHost, {
        rowKey: 'id',
        searchable: false,
        exportable: false,
        rows,
        columns: [
          { key: 'id', label: 'ID', width: 80 },
          { key: 'name', label: 'Name', width: 160 },
          { key: 'score', label: 'Score', width: 120 },
        ],
      });
      const hub = createMemoryTableSyncHub();
      const syncLocked = createTableStateSync(lockedTable, { transport: hub, scopes: ['columns'] });
      const syncPeer = createTableStateSync(unlockedPeer, { transport: hub, scopes: ['columns'] });

      unlockedPeer.setState({
        hiddenColumns: ['id', 'name'],
        pinnedColumns: { id: 'right' },
        columnOrder: ['score', 'name', 'id'],
      });
      const afterSyncLocked = lockedTable.getState();
      const headersAfterSync = Array.from(
        host.querySelectorAll('[role="columnheader"][data-pt-header-col-key]')
      ).map((el) => el.getAttribute('data-pt-header-col-key'));

      syncLocked.destroy();
      syncPeer.destroy();
      hub.destroy?.();
      cleanupControls();
      controlsHost.remove();
      host.remove();
      syncHost.remove();

      return {
        afterSetState,
        headersAfterSetState,
        idPinnedLeftStyle,
        afterViewRestore,
        afterSyncLocked,
        headersAfterSync,
      };
    });

    expect(res.afterSetState.hiddenColumns.sort()).toEqual(['name', 'score']);
    expect(res.afterSetState.pinnedColumns).toEqual({ id: 'left', name: 'left' });
    expect(res.afterSetState.columnOrder).toEqual(['id', 'name', 'score']);
    expect(res.headersAfterSetState).toEqual(['id']);
    expect(res.idPinnedLeftStyle).toBe(true);

    expect(res.afterViewRestore.hiddenColumns).toEqual(['score']);
    expect(res.afterViewRestore.pinnedColumns).toEqual({ id: 'left' });
    expect(res.afterViewRestore.columnOrder).toEqual(['id', 'name', 'score']);

    expect(res.afterSyncLocked.hiddenColumns).toEqual(['name']);
    expect(res.afterSyncLocked.pinnedColumns).toEqual({ id: 'left' });
    expect(res.afterSyncLocked.columnOrder).toEqual(['id', 'name', 'score']);
    expect(res.headersAfterSync).toEqual(['id', 'score']);
    expect(errors).toEqual([]);
  });

  test('TB57: setColumns and update reprocess local rows and prune removed base columns across queries', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb57-host';
      host.style.cssText = 'position:fixed;left:0;top:0;width:640px;height:260px;background:#fff;z-index:9999;';
      document.body.appendChild(host);

      const rows = [
        { id: '1', team: 'Alpha', metric: 10 },
        { id: '2', team: 'Beta', metric: 30 },
        { id: '3', team: 'Alpha', metric: 20 },
      ];
      const table = new PallattuTable(host, {
        rowKey: 'id',
        searchable: false,
        exportable: false,
        rows,
        columns: [
          { key: 'id', label: 'ID', width: 80 },
          { key: 'team', label: 'Team', width: 140 },
          { key: 'metric', label: 'Metric', width: 120, sortable: true, valueGetter: (r) => Number(r.metric) },
        ],
      });

      // 1. Sort ascending on valueGetter, then negate valueGetter via setColumns
      table.setSorts([{ key: 'metric', dir: 'asc' }]);
      const orderBefore = Array.from(host.querySelectorAll('[data-pt-row-key]'))
        .map((el) => el.getAttribute('data-pt-row-key'));

      table.setColumns([
        { key: 'id', label: 'ID', width: 80 },
        { key: 'team', label: 'Team', width: 140 },
        { key: 'metric', label: 'Metric', width: 120, sortable: true, valueGetter: (r) => -Number(r.metric) },
      ]);
      const orderAfterNegate = Array.from(host.querySelectorAll('[data-pt-row-key]'))
        .map((el) => el.getAttribute('data-pt-row-key'));

      // 2. Filter, group, sort, and expression on 'team', then remove 'team' via setColumns
      table.setColumnFilter('team', 'Alpha');
      table.setFilterExpression({ field: 'team', operator: 'equals', value: 'Alpha' });
      table.setGroupBy(['team']);
      table.setSorts([{ key: 'team', dir: 'asc' }, { key: 'id', dir: 'asc' }]);
      const countWhileFiltered = host.querySelectorAll('[data-pt-row-key]').length;

      table.setColumns([
        { key: 'id', label: 'ID', width: 80 },
        { key: 'metric', label: 'Metric', width: 120 },
      ]);
      const afterRemoveKeys = Array.from(host.querySelectorAll('[data-pt-row-key]'))
        .map((el) => el.getAttribute('data-pt-row-key'));
      const afterRemoveState = table.getState();

      // 3. Re-add 'team', pivot + filter on 'team', then remove 'team' via update()
      table.update({
        rowKey: 'id',
        searchable: false,
        exportable: false,
        rows,
        columns: [
          { key: 'id', label: 'ID', width: 80 },
          { key: 'team', label: 'Team', width: 140 },
          { key: 'metric', label: 'Metric', width: 120 },
        ],
        state: {
          columnFilters: { team: 'Beta' },
          pivot: { enabled: true, rowFields: ['id', 'team'], columnFields: [], values: [{ field: 'metric', aggFunc: 'sum' }] },
        },
      });
      const countWhilePivotedBeta = host.querySelectorAll('[data-pt-row-key]').length;
      const pivotBetaText = host.textContent ?? '';

      table.update({
        rowKey: 'id',
        searchable: false,
        exportable: false,
        rows,
        columns: [
          { key: 'id', label: 'ID', width: 80 },
          { key: 'metric', label: 'Metric', width: 120 },
        ],
      });
      const afterUpdatePivotRowCount = host.querySelectorAll('[data-pt-row-key]').length;
      const pivotAfterUpdateText = host.textContent ?? '';
      const afterUpdateState = table.getState();

      host.remove();
      return {
        orderBefore,
        orderAfterNegate,
        countWhileFiltered,
        afterRemoveKeys,
        afterRemoveState,
        countWhilePivotedBeta,
        pivotBetaHasAlpha: pivotBetaText.includes('Alpha'),
        pivotBetaHasBeta: pivotBetaText.includes('Beta'),
        afterUpdatePivotRowCount,
        pivotAfterHasMetric10: pivotAfterUpdateText.includes('10'),
        afterUpdateState,
      };
    });

    expect(res.orderBefore).toEqual(['1', '3', '2']);
    expect(res.orderAfterNegate).toEqual(['2', '3', '1']);
    expect(res.countWhileFiltered).toBe(2);
    expect(res.afterRemoveKeys).toEqual(['1', '2', '3']);
    expect(res.afterRemoveState.columnFilters).toEqual({});
    expect(res.afterRemoveState.filterExpression).toBeNull();
    expect(res.afterRemoveState.groupBy).toBeUndefined();
    expect(res.afterRemoveState.sorts).toEqual([{ key: 'id', dir: 'asc' }]);
    expect(res.countWhilePivotedBeta).toBe(2);
    expect(res.pivotBetaHasBeta).toBe(true);
    expect(res.pivotBetaHasAlpha).toBe(false);
    expect(res.afterUpdatePivotRowCount).toBe(3);
    expect(res.pivotAfterHasMetric10).toBe(true);
    expect(res.afterUpdateState.columnFilters).toEqual({});
    expect(res.afterUpdateState.pivot?.rowFields).toEqual(['id']);
    expect(errors).toEqual([]);
  });

  test('TB58: setColumns and update apply explicit pins, unpin on null, preserve omitted pins, and respect controlled state', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb58-host';
      host.style.cssText = 'position:fixed;left:0;top:0;width:460px;height:260px;background:#fff;z-index:9999;';
      document.body.appendChild(host);

      const rows = [
        { id: '1', name: 'Alpha', dept: 'Eng', amount: 10 },
        { id: '2', name: 'Beta', dept: 'Sales', amount: 20 },
      ];
      const table = new PallattuTable(host, {
        rowKey: 'id',
        searchable: false,
        exportable: false,
        pinnedTotals: true,
        rows,
        columns: [
          { key: 'id', label: 'ID', width: 90 },
          { key: 'name', label: 'Name', width: 180 },
          { key: 'dept', label: 'Dept', width: 180 },
          { key: 'amount', label: 'Amount', width: 140, aggFunc: 'sum' },
        ],
      });

      // User explicitly pins name left; id starts unpinned
      table.setColumnPin('name', 'left');

      // 1. Replace columns pinning id left and amount right, omitting name
      table.setColumns([
        { key: 'id', label: 'ID', width: 90, pinned: 'left' },
        { key: 'name', label: 'Name', width: 180 },
        { key: 'dept', label: 'Dept', width: 180 },
        { key: 'amount', label: 'Amount', width: 140, pinned: 'right', aggFunc: 'sum' },
      ]);

      const readPinDom = (colKey: string, side: 'left' | 'right') => {
        const prop = side === 'left' ? 'insetInlineStart' : 'insetInlineEnd';
        const header = host.querySelector<HTMLElement>(`[role="columnheader"][data-pt-header-col-key="${colKey}"]`);
        const cell = host.querySelector<HTMLElement>(`[data-pt-row-key="1"] [data-pt-col-key="${colKey}"]`);
        const totalCell = host.querySelector<HTMLElement>(`[data-pt-totals-row="true"] [data-pt-total-col="${colKey}"]`);
        return {
          headerPinned: Boolean(header?.style[prop]),
          bodyPinned: Boolean(cell?.style[prop]),
          totalPinned: Boolean(totalCell?.style[prop]),
        };
      };

      const readRenderedOrders = () => ({
        header: Array.from(host.querySelectorAll('[role="columnheader"][data-pt-header-col-key]'))
          .map((el) => el.getAttribute('data-pt-header-col-key')),
        body: Array.from(host.querySelectorAll('[data-pt-row-key="1"] [data-pt-col-key]'))
          .map((el) => el.getAttribute('data-pt-col-key')),
        totals: Array.from(host.querySelectorAll('[data-pt-totals-row="true"] [data-pt-total-col]'))
          .map((el) => el.getAttribute('data-pt-total-col')),
      });

      const stateAfterPin = table.getState().pinnedColumns;
      const domIdLeft = readPinDom('id', 'left');
      const domAmountRight = readPinDom('amount', 'right');

      // 2. Replace columns explicitly unpinning id via pinned: null while preserving name and amount
      table.setColumns([
        { key: 'id', label: 'ID', width: 90, pinned: null },
        { key: 'name', label: 'Name', width: 180 },
        { key: 'dept', label: 'Dept', width: 180 },
        { key: 'amount', label: 'Amount', width: 140, aggFunc: 'sum' },
      ]);
      const stateAfterUnpin = table.getState().pinnedColumns;
      const domIdAfterUnpin = readPinDom('id', 'left');
      const ordersAfterUnpin = readRenderedOrders();

      // 3. Controlled update() with state.pinnedColumns overrides column definition pinned
      table.update({
        rowKey: 'id',
        searchable: false,
        exportable: false,
        pinnedTotals: true,
        rows,
        columns: [
          { key: 'id', label: 'ID', width: 90, pinned: 'right' },
          { key: 'name', label: 'Name', width: 180 },
          { key: 'dept', label: 'Dept', width: 180 },
          { key: 'amount', label: 'Amount', width: 140, aggFunc: 'sum' },
        ],
        state: { pinnedColumns: { id: 'left' } },
      });
      const stateAfterControlled = table.getState().pinnedColumns;

      host.remove();
      return {
        stateAfterPin,
        domIdLeft,
        domAmountRight,
        stateAfterUnpin,
        domIdAfterUnpin,
        ordersAfterUnpin,
        stateAfterControlled,
      };
    });

    expect(res.stateAfterPin).toEqual({ id: 'left', name: 'left', amount: 'right' });
    expect(res.domIdLeft).toEqual({ headerPinned: true, bodyPinned: true, totalPinned: true });
    expect(res.domAmountRight).toEqual({ headerPinned: true, bodyPinned: true, totalPinned: true });
    expect(res.stateAfterUnpin).toEqual({ name: 'left', amount: 'right' });
    expect(res.domIdAfterUnpin).toEqual({ headerPinned: false, bodyPinned: false, totalPinned: false });
    expect(res.ordersAfterUnpin).toEqual({
      header: ['name', 'id', 'dept', 'amount'],
      body: ['name', 'id', 'dept', 'amount'],
      totals: ['name', 'id', 'dept', 'amount'],
    });
    expect(res.stateAfterControlled).toEqual({ id: 'left' });
    expect(errors).toEqual([]);
  });

  test('TB59: update applies pagination option changes and clamps currentPage when filtered results shrink', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const { PallattuTable } = await import('/packages/table/src/index.ts');
      const host = document.createElement('div');
      host.id = 'tb59-host';
      host.style.cssText = 'position:fixed;left:0;top:0;width:620px;height:280px;background:#fff;z-index:9999;';
      document.body.appendChild(host);

      const rows = [
        { id: '1', team: 'Alpha' },
        { id: '2', team: 'Alpha' },
        { id: '3', team: 'Alpha' },
        { id: '4', team: 'Beta' },
      ];
      const columns = [
        { key: 'id', label: 'ID', width: 90 },
        { key: 'team', label: 'Team', width: 180 },
      ];
      const table = new PallattuTable(host, {
        rowKey: 'id',
        searchable: false,
        exportable: false,
        rows,
        columns,
        pagination: { pageSize: 1, currentPage: 0 },
      });

      // 1. Move to page 2 at size 1, then update({ pagination: { pageSize: 2, currentPage: 0 } })
      table.setPage(2);
      const beforeUpdate = {
        info: table.getPaginationInfo(),
        keys: Array.from(host.querySelectorAll('[data-pt-row-key]')).map((el) => el.getAttribute('data-pt-row-key')),
      };

      table.update({
        rowKey: 'id',
        searchable: false,
        exportable: false,
        rows,
        columns,
        pagination: { pageSize: 2, currentPage: 0 },
      });
      const afterUpdate = {
        info: table.getPaginationInfo(),
        keys: Array.from(host.querySelectorAll('[data-pt-row-key]')).map((el) => el.getAttribute('data-pt-row-key')),
      };

      // 2. Navigate to page 1, filter to 1 row (Beta), then clear filter -> stays clamped at page 0
      table.setPage(1);
      table.setColumnFilter('team', 'Beta');
      const whileFiltered = table.getPaginationInfo();
      table.setColumnFilter('team', null);
      const afterClearFilter = {
        info: table.getPaginationInfo(),
        keys: Array.from(host.querySelectorAll('[data-pt-row-key]')).map((el) => el.getAttribute('data-pt-row-key')),
      };

      // 3. Toggle pagination off -> all 4 rows; toggle back on -> page 0 with new pageSize
      table.update({
        rowKey: 'id',
        searchable: false,
        exportable: false,
        rows,
        columns,
        pagination: false,
      });
      const whileDisabled = {
        info: table.getPaginationInfo(),
        keys: Array.from(host.querySelectorAll('[data-pt-row-key]')).map((el) => el.getAttribute('data-pt-row-key')),
      };

      table.update({
        rowKey: 'id',
        searchable: false,
        exportable: false,
        rows,
        columns,
        pagination: { pageSize: 2 },
      });
      const afterReEnable = {
        info: table.getPaginationInfo(),
        keys: Array.from(host.querySelectorAll('[data-pt-row-key]')).map((el) => el.getAttribute('data-pt-row-key')),
      };

      host.remove();
      return { beforeUpdate, afterUpdate, whileFiltered, afterClearFilter, whileDisabled, afterReEnable };
    });

    expect(res.beforeUpdate.info).toEqual({ enabled: true, page: 2, pageSize: 1, totalRows: 4, totalPages: 4 });
    expect(res.beforeUpdate.keys).toEqual(['3']);
    expect(res.afterUpdate.info).toEqual({ enabled: true, page: 0, pageSize: 2, totalRows: 4, totalPages: 2 });
    expect(res.afterUpdate.keys).toEqual(['1', '2']);
    expect(res.whileFiltered).toEqual({ enabled: true, page: 0, pageSize: 2, totalRows: 1, totalPages: 1 });
    expect(res.afterClearFilter.info).toEqual({ enabled: true, page: 0, pageSize: 2, totalRows: 4, totalPages: 2 });
    expect(res.afterClearFilter.keys).toEqual(['1', '2']);
    expect(res.whileDisabled.info.enabled).toBe(false);
    expect(res.whileDisabled.keys).toEqual(['1', '2', '3', '4']);
    expect(res.afterReEnable.info).toEqual({ enabled: true, page: 0, pageSize: 2, totalRows: 4, totalPages: 2 });
    expect(res.afterReEnable.keys).toEqual(['1', '2']);
    expect(errors).toEqual([]);
  });

  test('TB60: groupDefaultExpanded persists expandedGroups across nested groups, named views, and element reconnect', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const {
        PallattuTable,
        mountTableAnalysisControls,
        registerTableElement,
      } = await import('/packages/table/src/index.ts');
      registerTableElement();

      const rows = [
        { id: '1', region: 'North', team: 'Core', name: 'Ada' },
        { id: '2', region: 'North', team: 'Platform', name: 'Linus' },
        { id: '3', region: 'South', team: 'Data', name: 'Grace' },
      ];
      const columns = [
        { key: 'id', label: 'ID', width: 70 },
        { key: 'region', label: 'Region', width: 120 },
        { key: 'team', label: 'Team', width: 120 },
        { key: 'name', label: 'Name', width: 140 },
      ];

      // 1. Nested groups with groupDefaultExpanded: 0 + named views
      const host = document.createElement('div');
      host.id = 'tb60-host';
      host.style.cssText = 'position:fixed;left:0;top:0;width:620px;height:280px;background:#fff;z-index:9999;';
      const controlsHost = document.createElement('div');
      document.body.append(controlsHost, host);

      const table = new PallattuTable(host, {
        rowKey: 'id',
        searchable: false,
        exportable: false,
        rows,
        columns,
        groupBy: ['region', 'team'],
        groupDefaultExpanded: 0,
      });

      const readDataKeys = (root: ParentNode) =>
        Array.from(root.querySelectorAll('[data-pt-row-key]'))
          .map((el) => el.getAttribute('data-pt-row-key'));

      const readGroupRows = (root: ParentNode) =>
        Array.from(root.querySelectorAll<HTMLElement>('[role="row"][aria-expanded]'));

      const initialDataKeys = readDataKeys(host);

      // Expand all nested branches, save named view, collapse all, then reopen named view
      table.expandAllGroups();
      const afterExpandAllKeys = readDataKeys(host);
      const expandedSnapshot = table.getState();

      let views = [{ name: 'AllExpanded', state: expandedSnapshot }];
      const cleanupControls = mountTableAnalysisControls(controlsHost, table, {
        load: () => views,
        save: (v) => { views = v; },
      });

      // Partial single nested branch override saved via named-view controls
      table.collapseAllGroups();
      const northGroup = readGroupRows(host).find((el) => el.textContent?.includes('North'));
      if (!northGroup) throw new Error('missing North group row');
      northGroup.click();
      const coreGroup = readGroupRows(host).find((el) => el.textContent?.includes('Core'));
      if (!coreGroup) throw new Error('missing Core nested group row');
      coreGroup.click();
      const partialKeys = readDataKeys(host);
      const viewNameInput = controlsHost.querySelector<HTMLInputElement>('input');
      const saveBtn = Array.from(controlsHost.querySelectorAll('button')).find((b) => /save/i.test(b.textContent ?? ''));
      if (!viewNameInput || !saveBtn) throw new Error('missing view save controls');
      viewNameInput.value = 'OnlyCore';
      saveBtn.click();

      table.collapseAllGroups();
      const afterCollapseAllKeys = readDataKeys(host);

      const select = controlsHost.querySelector('select');
      const openBtn = Array.from(controlsHost.querySelectorAll('button')).find((b) => /open/i.test(b.textContent ?? ''));
      if (!select || !openBtn) throw new Error('missing view controls');

      select.value = 'AllExpanded';
      openBtn.click();
      const reopenedAllKeys = readDataKeys(host);

      select.value = 'OnlyCore';
      openBtn.click();
      const reopenedPartialKeys = readDataKeys(host);

      // 2. Web Component disconnect & reconnect with groupDefaultExpanded: 0
      const el = document.createElement('pallattu-table') as HTMLElement & {
        rows: typeof rows;
        columns: typeof columns;
        options: Record<string, unknown>;
        table: { expandAllGroups: () => void } | null;
      };
      el.style.cssText = 'position:fixed;left:0;top:290px;width:620px;height:240px;background:#fff;z-index:9999;';
      el.options = {
        rowKey: 'id',
        searchable: false,
        exportable: false,
        rows,
        columns,
        groupBy: 'region',
        groupDefaultExpanded: 0,
      };
      document.body.appendChild(el);
      el.table?.expandAllGroups();
      const beforeDisconnectKeys = readDataKeys(el);
      el.remove();
      document.body.appendChild(el);
      const afterReconnectKeys = readDataKeys(el);

      el.remove();
      cleanupControls();
      controlsHost.remove();
      host.remove();

      return {
        initialDataKeys,
        afterExpandAllKeys,
        expandedCount: expandedSnapshot.expandedGroups?.length ?? 0,
        partialKeys,
        afterCollapseAllKeys,
        reopenedAllKeys,
        reopenedPartialKeys,
        beforeDisconnectKeys,
        afterReconnectKeys,
      };
    });

    expect(res.initialDataKeys).toEqual([]);
    expect(res.afterExpandAllKeys).toEqual(['1', '2', '3']);
    expect(res.expandedCount).toBeGreaterThanOrEqual(5);
    expect(res.partialKeys).toEqual(['1']);
    expect(res.afterCollapseAllKeys).toEqual([]);
    expect(res.reopenedAllKeys).toEqual(['1', '2', '3']);
    expect(res.reopenedPartialKeys).toEqual(['1']);
    expect(res.beforeDisconnectKeys).toEqual(['1', '2', '3']);
    expect(res.afterReconnectKeys).toEqual(['1', '2', '3']);
    expect(errors).toEqual([]);
  });

  test('TB61: keyboard focus movement and Find notify subscribeState once per move and sync linked tables without loops', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const {
        PallattuTable,
        createMemoryTableSyncHub,
        createTableStateSync,
      } = await import('/packages/table/src/index.ts');

      const hostA = document.createElement('div');
      hostA.id = 'tb61-a';
      hostA.style.cssText = 'position:fixed;left:0;top:0;width:620px;height:220px;background:#fff;z-index:9999;';
      const hostB = document.createElement('div');
      hostB.id = 'tb61-b';
      hostB.style.cssText = 'position:fixed;left:0;top:230px;width:620px;height:220px;background:#fff;z-index:9999;';
      document.body.append(hostA, hostB);

      const rows = [
        { id: 'R1', name: 'Alpha', tag: 'Alpha Match' },
        { id: 'R2', name: 'Beta', tag: 'Alpha Second' },
        { id: 'R3', name: 'Gamma', tag: 'Other' },
      ];
      const columns = [
        { key: 'id', label: 'ID', width: 90 },
        { key: 'name', label: 'Name', width: 150 },
        { key: 'tag', label: 'Tag', width: 160 },
      ];

      const tableA = new PallattuTable(hostA, { rowKey: 'id', searchable: false, exportable: false, rows, columns });
      const tableB = new PallattuTable(hostB, { rowKey: 'id', searchable: false, exportable: false, rows, columns });

      const hub = createMemoryTableSyncHub();
      let publishedCount = 0;
      const wrappedHub = {
        publish: (env: Parameters<typeof hub.publish>[0]) => {
          publishedCount += 1;
          hub.publish(env);
        },
        subscribe: hub.subscribe,
        destroy: hub.destroy,
      };
      const syncA = createTableStateSync(tableA, { transport: wrappedHub, scopes: ['selection'], originId: 'a' });
      const syncB = createTableStateSync(tableB, { transport: wrappedHub, scopes: ['selection'], originId: 'b' });

      const seenFocusA: Array<string | null> = [];
      const seenFocusB: Array<string | null> = [];
      tableA.subscribeState((s) => seenFocusA.push(s.focusedRowKey));
      tableB.subscribeState((s) => seenFocusB.push(s.focusedRowKey));

      // Focus cell on R1 and test keyboard navigation
      const firstCell = hostA.querySelector<HTMLElement>('[data-pt-row-key="R1"] [data-pt-col-key="id"]');
      if (!firstCell) throw new Error('missing R1 cell');
      firstCell.click();

      const scrollerA = hostA.querySelector<HTMLElement>('[role="grid"]');
      if (!scrollerA) throw new Error('missing grid scroller');
      scrollerA.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); // boundary no-op
      scrollerA.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); // same row no-op
      scrollerA.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); // R1 -> R2

      const afterArrowDown = {
        a: tableA.getFocusedRowKey(),
        b: tableB.getFocusedRowKey(),
        seenA: [...seenFocusA],
        seenB: [...seenFocusB],
        publishedCount,
      };

      // Find query matches R1 (2 cells) then R2 (1 cell):
      // Match 0 = R1:name (focus R2 -> R1: 1 emit), Match 1 = R1:tag (same row: 0 emit), Match 2 = R2:tag (R1 -> R2: 1 emit)
      tableA.setFindQuery('Alpha');
      const afterFind0 = { a: tableA.getFocusedRowKey(), b: tableB.getFocusedRowKey(), countA: seenFocusA.length };
      tableA.findNext();
      const afterFind1SameRow = { a: tableA.getFocusedRowKey(), b: tableB.getFocusedRowKey(), countA: seenFocusA.length };
      tableA.findNext();
      const afterFind2NextRow = { a: tableA.getFocusedRowKey(), b: tableB.getFocusedRowKey(), countA: seenFocusA.length, publishedCount };

      syncA.destroy();
      syncB.destroy();
      hub.destroy?.();
      hostA.remove();
      hostB.remove();

      return { afterArrowDown, afterFind0, afterFind1SameRow, afterFind2NextRow };
    });

    expect(res.afterArrowDown).toEqual({
      a: 'R2',
      b: 'R2',
      seenA: ['R1', 'R2'],
      seenB: ['R1', 'R2'],
      publishedCount: 2,
    });
    expect(res.afterFind0).toEqual({ a: 'R1', b: 'R1', countA: 3 });
    expect(res.afterFind1SameRow).toEqual({ a: 'R1', b: 'R1', countA: 3 });
    expect(res.afterFind2NextRow).toEqual({ a: 'R2', b: 'R2', countA: 4, publishedCount: 4 });
    expect(errors).toEqual([]);
  });

  test('TB62: receiver state sync enforces its own scopes when paired with a broader publisher', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const {
        PallattuTable,
        createMemoryTableSyncHub,
        createTableStateSync,
      } = await import('/packages/table/src/index.ts');

      const hostPub = document.createElement('div');
      hostPub.id = 'tb62-pub';
      hostPub.style.cssText = 'position:fixed;left:0;top:0;width:620px;height:210px;background:#fff;z-index:9999;';
      const hostSub = document.createElement('div');
      hostSub.id = 'tb62-sub';
      hostSub.style.cssText = 'position:fixed;left:0;top:220px;width:620px;height:210px;background:#fff;z-index:9999;';
      document.body.append(hostPub, hostSub);

      const rows = [
        { id: '1', name: 'Alpha', dept: 'Eng' },
        { id: '2', name: 'Beta', dept: 'Sales' },
      ];
      const columns = [
        { key: 'id', label: 'ID', width: 90 },
        { key: 'name', label: 'Name', width: 150 },
        { key: 'dept', label: 'Dept', width: 150 },
      ];

      const pub = new PallattuTable(hostPub, { rowKey: 'id', selectable: true, searchable: true, exportable: false, rows, columns });
      const sub = new PallattuTable(hostSub, { rowKey: 'id', selectable: true, searchable: true, exportable: false, rows, columns });

      const hub = createMemoryTableSyncHub();
      let subAppliedPatches: Record<string, unknown>[] = [];
      const syncPub = createTableStateSync(pub, { transport: hub, scopes: ['search', 'columns', 'selection'], originId: 'pub' });
      const syncSub = createTableStateSync(sub, {
        transport: hub,
        scopes: ['search'],
        originId: 'sub',
        onSyncApplied: (env) => subAppliedPatches.push(env.state as Record<string, unknown>),
      });

      // Hiding column and selecting rows on broader publisher must not affect search-only subscriber
      pub.setColumnVisibility('dept', false);
      pub.setSelectedRowKeys(['1']);
      const subAfterOutOfScope = {
        hiddenColumns: sub.getState().hiddenColumns,
        selectedKeys: sub.getSelectedRowKeys(),
        visibleHeaders: Array.from(hostSub.querySelectorAll('[role="columnheader"][data-pt-header-col-key]'))
          .map((el) => el.getAttribute('data-pt-header-col-key')),
        applied: [...subAppliedPatches],
      };

      // Mixed patch updates search on subscriber while keeping columns & selection isolated
      pub.setState({ hiddenColumns: ['name'], selectedRowKeys: ['2'], searchQuery: 'Beta' });
      const subAfterMixed = {
        searchQuery: sub.getState().searchQuery,
        hiddenColumns: sub.getState().hiddenColumns,
        selectedKeys: sub.getSelectedRowKeys(),
        visibleRows: Array.from(hostSub.querySelectorAll('[data-pt-row-key]')).map((el) => el.getAttribute('data-pt-row-key')),
        applied: [...subAppliedPatches],
      };

      syncPub.destroy();
      syncSub.destroy();
      hub.destroy?.();
      hostPub.remove();
      hostSub.remove();

      return { subAfterOutOfScope, subAfterMixed };
    });

    expect(res.subAfterOutOfScope).toEqual({
      hiddenColumns: [],
      selectedKeys: [],
      visibleHeaders: ['id', 'name', 'dept'],
      applied: [],
    });
    expect(res.subAfterMixed).toEqual({
      searchQuery: 'beta',
      hiddenColumns: [],
      selectedKeys: [],
      visibleRows: ['2'],
      applied: [{ searchQuery: 'beta' }],
    });
    expect(errors).toEqual([]);
  });

  test('TB63: ignores out-of-order, duplicate, and delayed cross-origin search messages across pause and resume', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const {
        PallattuTable,
        createMemoryTableSyncHub,
        createTableStateSync,
      } = await import('/packages/table/src/index.ts');

      const host = document.createElement('div');
      host.id = 'tb63-host';
      host.style.cssText = 'position:fixed;left:0;top:0;width:620px;height:240px;background:#fff;z-index:9999;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rowKey: 'id',
        searchable: true,
        exportable: false,
        rows: [
          { id: '1', name: 'Alpha' },
          { id: '2', name: 'Beta' },
          { id: '3', name: 'Gamma' },
        ],
        columns: [
          { key: 'id', label: 'ID', width: 90 },
          { key: 'name', label: 'Name', width: 200 },
        ],
      });

      const hub = createMemoryTableSyncHub();
      const sync = createTableStateSync(table, {
        transport: hub,
        scopes: ['search'],
        originId: 'viewer',
      });

      const send = (originId: string, seq: number, timestamp: number, searchQuery: string) => {
        hub.publish({
          kind: 'pallattu-table-state',
          version: 1,
          originId,
          seq,
          timestamp,
          state: { searchQuery },
        });
      };

      const snapshot = () => ({
        searchQuery: table.getState().searchQuery,
        rows: Array.from(host.querySelectorAll('[data-pt-row-key]')).map((el) => el.getAttribute('data-pt-row-key')),
      });

      // Deliver seq 2 followed by seq 1 and duplicate seq 2 from same origin
      send('remote-a', 2, 2000, 'beta');
      send('remote-a', 1, 2100, 'alpha');
      send('remote-a', 2, 2200, 'gamma');
      const afterSameOrigin = snapshot();

      // Delayed older cross-origin message ignored; newer cross-origin message accepted
      send('remote-b', 1, 1500, 'alpha');
      const afterStaleCross = snapshot();
      send('remote-b', 1, 2500, 'gamma');
      const afterNewerCross = snapshot();

      // Pause ignores incoming seq 3, resume allows seq 3 afterward
      sync.pause();
      send('remote-a', 3, 2600, 'alpha');
      const whilePaused = snapshot();
      sync.resume();
      send('remote-a', 3, 2700, 'alpha');
      const afterResume = snapshot();

      sync.destroy();
      hub.destroy?.();
      host.remove();
      return { afterSameOrigin, afterStaleCross, afterNewerCross, whilePaused, afterResume };
    });

    expect(res.afterSameOrigin).toEqual({ searchQuery: 'beta', rows: ['2'] });
    expect(res.afterStaleCross).toEqual({ searchQuery: 'beta', rows: ['2'] });
    expect(res.afterNewerCross).toEqual({ searchQuery: 'gamma', rows: ['3'] });
    expect(res.whilePaused).toEqual({ searchQuery: 'gamma', rows: ['3'] });
    expect(res.afterResume).toEqual({ searchQuery: 'alpha', rows: ['1'] });
    expect(errors).toEqual([]);
  });

  test('TB64: out-of-scope local actions do not stall remote updates under ignore-remote-when-dirty while real local edits stay protected', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const {
        PallattuTable,
        createMemoryTableSyncHub,
        createTableStateSync,
      } = await import('/packages/table/src/index.ts');

      const host = document.createElement('div');
      host.id = 'tb64-host';
      host.style.cssText = 'position:fixed;left:0;top:0;width:620px;height:240px;background:#fff;z-index:9999;';
      document.body.appendChild(host);

      const table = new PallattuTable(host, {
        rowKey: 'id',
        searchable: true,
        exportable: false,
        rows: [
          { id: '1', name: 'Alpha', dept: 'Eng' },
          { id: '2', name: 'Beta', dept: 'Sales' },
          { id: '3', name: 'Gamma', dept: 'Ops' },
        ],
        columns: [
          { key: 'id', label: 'ID', width: 90 },
          { key: 'name', label: 'Name', width: 150 },
          { key: 'dept', label: 'Dept', width: 150 },
        ],
      });

      const hub = createMemoryTableSyncHub();
      const sync = createTableStateSync(table, {
        transport: hub,
        originId: 'viewer',
        scopes: ['search'],
        debounceMs: 60,
        conflictPolicy: 'ignore-remote-when-dirty',
      });

      // 1. Hide a column (out-of-scope for search-only sync) -> next remote search applies immediately
      table.setColumnVisibility('dept', false);
      hub.publish({
        kind: 'pallattu-table-state',
        version: 1,
        originId: 'remote',
        seq: 1,
        timestamp: Date.now() + 10,
        state: { searchQuery: 'beta' },
      });
      const afterColumnHideRemoteSearch = {
        searchQuery: table.getState().searchQuery,
        rows: Array.from(host.querySelectorAll('[data-pt-row-key]')).map((el) => el.getAttribute('data-pt-row-key')),
      };

      // 2. Real debounced local search change protects against remote overwrite during debounce
      table.setSearchQuery('gamma');
      hub.publish({
        kind: 'pallattu-table-state',
        version: 1,
        originId: 'remote',
        seq: 2,
        timestamp: Date.now() + 20,
        state: { searchQuery: 'alpha' },
      });
      const duringLocalDebounce = {
        searchQuery: table.getState().searchQuery,
        rows: Array.from(host.querySelectorAll('[data-pt-row-key]')).map((el) => el.getAttribute('data-pt-row-key')),
      };

      await new Promise((r) => setTimeout(r, 90));
      hub.publish({
        kind: 'pallattu-table-state',
        version: 1,
        originId: 'remote',
        seq: 3,
        timestamp: Date.now() + 30,
        state: { searchQuery: 'alpha' },
      });
      const afterDebounceFlushed = {
        searchQuery: table.getState().searchQuery,
        rows: Array.from(host.querySelectorAll('[data-pt-row-key]')).map((el) => el.getAttribute('data-pt-row-key')),
      };

      sync.destroy();
      hub.destroy?.();
      host.remove();
      return { afterColumnHideRemoteSearch, duringLocalDebounce, afterDebounceFlushed };
    });

    expect(res.afterColumnHideRemoteSearch).toEqual({ searchQuery: 'beta', rows: ['2'] });
    expect(res.duringLocalDebounce).toEqual({ searchQuery: 'gamma', rows: ['3'] });
    expect(res.afterDebounceFlushed).toEqual({ searchQuery: 'alpha', rows: ['1'] });
    expect(errors).toEqual([]);
  });

  test('TB65: linked tables propagate cleared grouping, cleared pivot, and removed last calculated column', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const {
        PallattuTable,
        createMemoryTableSyncHub,
        createTableStateSync,
      } = await import('/packages/table/src/index.ts');

      const hostA = document.createElement('div');
      hostA.id = 'tb65-a';
      hostA.style.cssText = 'position:fixed;left:0;top:0;width:620px;height:210px;background:#fff;z-index:9999;';
      const hostB = document.createElement('div');
      hostB.id = 'tb65-b';
      hostB.style.cssText = 'position:fixed;left:0;top:220px;width:620px;height:210px;background:#fff;z-index:9999;';
      document.body.append(hostA, hostB);

      const rows = [
        { id: '1', team: 'Alpha', amount: 10 },
        { id: '2', team: 'Beta', amount: 20 },
      ];
      const columns = [
        { key: 'id', label: 'ID', width: 80 },
        { key: 'team', label: 'Team', width: 140 },
        { key: 'amount', label: 'Amount', width: 120 },
      ];

      const tableA = new PallattuTable(hostA, { rowKey: 'id', searchable: false, exportable: false, rows, columns });
      const tableB = new PallattuTable(hostB, { rowKey: 'id', searchable: false, exportable: false, rows, columns });

      const hub = createMemoryTableSyncHub();
      const scopes = ['grouping', 'pivot', 'calculatedColumns'] as const;
      const syncA = createTableStateSync(tableA, { transport: hub, scopes: [...scopes], originId: 'a' });
      const syncB = createTableStateSync(tableB, { transport: hub, scopes: [...scopes], originId: 'b' });

      // 1. Enable grouping then clear it -> receiver B ungroups cleanly
      tableA.setGroupBy(['team']);
      const groupedB = {
        groupBy: tableB.getState().groupBy,
        groupRows: hostB.querySelectorAll('[role="row"][aria-expanded]').length,
      };
      tableA.setGroupBy(undefined);
      const ungroupedB = {
        groupBy: tableB.getState().groupBy,
        groupRows: hostB.querySelectorAll('[role="row"][aria-expanded]').length,
        dataRows: hostB.querySelectorAll('[data-pt-row-key]').length,
      };

      // 2. Enable pivot then clear it -> receiver B unpivots cleanly
      tableA.setPivotConfig({
        enabled: true,
        rowFields: ['team'],
        columnFields: [],
        values: [{ field: 'amount', aggFunc: 'sum' }],
      });
      const pivotedB = {
        isPivot: tableB.isPivotActive(),
        headers: Array.from(hostB.querySelectorAll('[role="columnheader"][data-pt-header-col-key]'))
          .map((el) => el.getAttribute('data-pt-header-col-key')),
      };
      tableA.setPivotConfig(null);
      const unpivotedB = {
        isPivot: tableB.isPivotActive(),
        pivotState: tableB.getState().pivot,
        headers: Array.from(hostB.querySelectorAll('[role="columnheader"][data-pt-header-col-key]'))
          .map((el) => el.getAttribute('data-pt-header-col-key')),
      };

      // 3. Add a calculated column then remove the last calculated column -> receiver B removes header & definition
      const calcErrs = tableA.setCalculatedColumns([{ key: 'doubled', label: 'Doubled', formula: 'amount * 2' }]);
      if (calcErrs.size > 0) throw new Error('unexpected formula error: ' + JSON.stringify([...calcErrs.entries()]));
      const withCalcB = {
        calcCount: tableB.getCalculatedColumns().length,
        headers: Array.from(hostB.querySelectorAll('[role="columnheader"][data-pt-header-col-key]'))
          .map((el) => el.getAttribute('data-pt-header-col-key')),
      };
      tableA.setCalculatedColumns([]);
      const clearedCalcB = {
        calcCount: tableB.getCalculatedColumns().length,
        headers: Array.from(hostB.querySelectorAll('[role="columnheader"][data-pt-header-col-key]'))
          .map((el) => el.getAttribute('data-pt-header-col-key')),
      };

      syncA.destroy();
      syncB.destroy();
      hub.destroy?.();
      hostA.remove();
      hostB.remove();

      return { groupedB, ungroupedB, pivotedB, unpivotedB, withCalcB, clearedCalcB };
    });

    expect(res.groupedB).toEqual({ groupBy: ['team'], groupRows: 2 });
    expect(res.ungroupedB).toEqual({ groupBy: undefined, groupRows: 0, dataRows: 2 });
    expect(res.pivotedB.isPivot).toBe(true);
    expect(res.unpivotedB).toEqual({
      isPivot: false,
      pivotState: undefined,
      headers: ['id', 'team', 'amount'],
    });
    expect(res.withCalcB).toEqual({ calcCount: 1, headers: ['id', 'team', 'amount', 'doubled'] });
    expect(res.clearedCalcB).toEqual({ calcCount: 0, headers: ['id', 'team', 'amount'] });
    expect(errors).toEqual([]);
  });

  test('TB66: <pallattu-table> resets removed options attribute across removal, replacement, property fallback, and reconnect', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const res = await page.evaluate(async () => {
      const { registerTableElement } = await import('/packages/table/src/index.ts');
      registerTableElement();

      const readKeys = (root: ParentNode) =>
        Array.from(root.querySelectorAll('[data-pt-row-key]')).map((el) => el.getAttribute('data-pt-row-key'));

      const el = document.createElement('pallattu-table') as HTMLElement & {
        rows: Array<Record<string, unknown>>;
        options: Record<string, unknown> | undefined;
      };
      el.style.cssText = 'position:fixed;left:0;top:0;width:620px;height:240px;background:#fff;z-index:9999;';
      el.setAttribute(
        'options',
        JSON.stringify({
          rowKey: 'id',
          searchable: false,
          exportable: false,
          rows: [
            { id: '1', name: 'Alpha' },
            { id: '2', name: 'Beta' },
            { id: '3', name: 'Gamma' },
          ],
          columns: [
            { key: 'id', label: 'ID', width: 90 },
            { key: 'name', label: 'Name', width: 180 },
          ],
        })
      );
      document.body.appendChild(el);
      const initialKeys = readKeys(el);

      // Removing options attribute clears attribute-supplied rows back to default empty rows
      el.removeAttribute('options');
      const afterRemoveAttrKeys = readKeys(el);

      // Replacing options attribute applies new attribute rows
      el.setAttribute(
        'options',
        JSON.stringify({
          rowKey: 'id',
          searchable: false,
          exportable: false,
          rows: [{ id: '4', name: 'Delta' }],
          columns: [
            { key: 'id', label: 'ID', width: 90 },
            { key: 'name', label: 'Name', width: 180 },
          ],
        })
      );
      const afterReplaceAttrKeys = readKeys(el);

      // Explicit JS rows property wins over attribute and survives attribute removal
      el.rows = [{ id: 'P1', name: 'PropRow' }];
      const withPropAndAttr = readKeys(el);
      el.removeAttribute('options');
      const afterRemoveWithProp = readKeys(el);

      // Attribute-only element: disconnect, remove attribute, and reconnect -> default empty rows
      el.remove();
      const el2 = document.createElement('pallattu-table') as HTMLElement;
      el2.style.cssText = 'position:fixed;left:0;top:250px;width:620px;height:200px;background:#fff;z-index:9999;';
      el2.setAttribute(
        'options',
        JSON.stringify({
          rowKey: 'id',
          searchable: false,
          exportable: false,
          rows: [{ id: '5', name: 'Epsilon' }],
          columns: [
            { key: 'id', label: 'ID', width: 90 },
            { key: 'name', label: 'Name', width: 180 },
          ],
        })
      );
      document.body.appendChild(el2);
      const beforeDisconnectKeys = readKeys(el2);
      el2.remove();
      el2.removeAttribute('options');
      document.body.appendChild(el2);
      const afterReconnectKeys = readKeys(el2);

      el2.remove();
      return {
        initialKeys,
        afterRemoveAttrKeys,
        afterReplaceAttrKeys,
        withPropAndAttr,
        afterRemoveWithProp,
        beforeDisconnectKeys,
        afterReconnectKeys,
      };
    });

    expect(res.initialKeys).toEqual(['1', '2', '3']);
    expect(res.afterRemoveAttrKeys).toEqual([]);
    expect(res.afterReplaceAttrKeys).toEqual(['4']);
    expect(res.withPropAndAttr).toEqual(['P1']);
    expect(res.afterRemoveWithProp).toEqual(['P1']);
    expect(res.beforeDisconnectKeys).toEqual(['5']);
    expect(res.afterReconnectKeys).toEqual([]);
    expect(errors).toEqual([]);
  });
});
