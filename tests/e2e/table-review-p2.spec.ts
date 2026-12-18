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
});
