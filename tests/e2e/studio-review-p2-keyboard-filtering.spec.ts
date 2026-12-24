import { expect, test } from '@playwright/test';

const PACKED_BASE = 'http://127.0.0.1:4179';

test('Deck review P2 (DK40-DK44, DK46): filter accessibility, focus preservation, typed values, page tabs, and history focus', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto(`${PACKED_BASE}/studio.html`);

  // 1. DK40, DK41, DK43, DK44: accessible labels, focus preservation, typed values, and control/widget ID collision
  await page.evaluate(async () => {
    const { Deck, createDefaultConfig } = await import('@pallattu/deck');
    const host = document.createElement('div');
    host.id = 'p2-filter-host';
    host.style.width = '1100px';
    document.body.appendChild(host);

    const deck = new Deck({
      config: createDefaultConfig({
        id: 'p2-filters',
        widgets: [
          {
            id: 'orders',
            type: 'table',
            title: 'Orders',
            position: { x: 0, y: 0, w: 12, h: 4 },
            datasetId: 'orders',
          },
        ],
        filterControls: [
          { id: 'orders', datasetId: 'orders', field: 'region', label: 'Region', kind: 'select' },
          { id: 'fc-cat', datasetId: 'orders', field: 'category', label: 'Category', kind: 'select' },
          { id: 'fc-ms-region', datasetId: 'orders', field: 'region', label: 'Regions', kind: 'multiSelect' },
          { id: 'fc-ms-cat', datasetId: 'orders', field: 'category', label: 'Categories', kind: 'multiSelect' },
          { id: 'fc-code', datasetId: 'orders', field: 'code', label: 'Code', kind: 'select' },
          { id: 'fc-codes', datasetId: 'orders', field: 'code', label: 'Codes', kind: 'multiSelect' },
          { id: 'fc-amt', datasetId: 'orders', field: 'amount', label: 'Amount', kind: 'range' },
        ],
      }),
      datasets: [
        {
          id: 'orders',
          rows: [
            { region: 'North', category: 'Hardware', code: 1, amount: 10 },
            { region: 'North', category: 'Software', code: '1', amount: 25 },
            { region: 'South', category: 'Hardware', code: 2, amount: 50 },
          ],
        },
      ],
    });
    deck.mount(host);
    (window as unknown as Record<string, unknown>).__p2Deck = deck;
  });

  const host = page.locator('#p2-filter-host');
  const filterBar = host.locator('.pd-filter-bar');

  // DK40: distinct accessible names for selects and multi-selects with identical default ("All") values
  const regionSelect = filterBar.getByLabel('Region', { exact: true });
  const categorySelect = filterBar.getByLabel('Category', { exact: true });
  await expect(regionSelect).toBeVisible();
  await expect(categorySelect).toBeVisible();
  await expect(filterBar.locator('summary[aria-label="Regions: All"]')).toBeVisible();
  await expect(filterBar.locator('summary[aria-label="Categories: All"]')).toBeVisible();

  // DK41 + DK44: selecting in filter control sharing widget ID "orders" keeps focus AND filters the table
  await regionSelect.focus();
  await regionSelect.selectOption({ label: 'North' });
  await expect(regionSelect).toBeFocused();
  const filteredRowsCount = await page.evaluate(() => {
    const d = (window as unknown as { __p2Deck: { query: (s: { datasetId: string }, id?: string) => { rows: unknown[] } } }).__p2Deck;
    return d.query({ datasetId: 'orders' }, 'orders').rows.length;
  });
  expect(filteredRowsCount).toBe(2);

  // DK41: multi-select keeps focus on exact checkbox after toggling
  const regionsSummary = filterBar.locator('summary[data-pd-filter-focus="multiselect-summary:fc-ms-region"]');
  await regionsSummary.click();
  const firstChk = filterBar.locator('input[data-pd-filter-focus="multiselect-opt:fc-ms-region:string:North"]');
  await firstChk.focus();
  await firstChk.click();
  await expect(firstChk).toBeFocused();
  await expect(filterBar.locator('summary[aria-label="Regions: North"]')).toBeVisible();
  // Select a second option immediately without restarting
  const secondChk = filterBar.locator('input[data-pd-filter-focus="multiselect-opt:fc-ms-region:string:South"]');
  await secondChk.click();
  await expect(secondChk).toBeFocused();
  await expect(filterBar.locator('summary[aria-label="Regions: 2 selected"]')).toBeVisible();

  // DK41: committing range min and pressing Tab moves focus directly to range max (not document.body)
  const minInput = filterBar.locator('input[data-pd-filter-focus="range-min:fc-amt"]');
  const maxInput = filterBar.locator('input[data-pd-filter-focus="range-max:fc-amt"]');
  await minInput.focus();
  await minInput.fill('15');
  await page.keyboard.press('Tab');
  await expect(maxInput).toBeFocused();

  // DK43: selecting string "1" vs numeric 1 in single select and multi-select preserves exact types
  const codeSelect = filterBar.getByLabel('Code', { exact: true });
  await codeSelect.selectOption({ label: '1 (string)' });
  const singleTypeAndVal = await page.evaluate(() => {
    const d = (window as unknown as { __p2Deck: { exportConfig: () => { filters: Array<{ id?: string; value: unknown }> } } }).__p2Deck;
    const f = d.exportConfig().filters.find((x) => x.id === 'fc-code');
    return { type: typeof f?.value, value: f?.value };
  });
  expect(singleTypeAndVal).toEqual({ type: 'string', value: '1' });

  const codesSummary = filterBar.locator('summary[data-pd-filter-focus="multiselect-summary:fc-codes"]');
  await codesSummary.click();
  await filterBar.locator('input[data-pd-filter-focus="multiselect-opt:fc-codes:string:1"]').click();
  await codesSummary.click();
  await codesSummary.click();
  const numCheckedAfterReopen = await filterBar
    .locator('input[data-pd-filter-focus="multiselect-opt:fc-codes:number:1"]')
    .isChecked();
  const strCheckedAfterReopen = await filterBar
    .locator('input[data-pd-filter-focus="multiselect-opt:fc-codes:string:1"]')
    .isChecked();
  expect(numCheckedAfterReopen).toBe(false);
  expect(strCheckedAfterReopen).toBe(true);

  await page.evaluate(() => {
    (window as unknown as { __p2Deck: { destroy: () => void } }).__p2Deck.destroy();
    document.getElementById('p2-filter-host')?.remove();
  });

  // 2. DK42: page tabs roving tabindex, Arrow/Home/End navigation, panel association, and page deletion focus
  await page.evaluate(async () => {
    const { Deck, createDefaultConfig } = await import('@pallattu/deck');
    const hostEl = document.createElement('div');
    hostEl.id = 'p2-tabs-host';
    hostEl.style.width = '1000px';
    document.body.appendChild(hostEl);
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'p2-tabs',
        pages: [
          { id: 'p1', title: 'Overview' },
          { id: 'p2', title: 'Details' },
          { id: 'p3', title: 'Summary' },
        ],
        activePageId: 'p1',
        widgets: [
          { id: 'w-p1', type: 'kpi', title: 'K1', pageId: 'p1', position: { x: 0, y: 0, w: 4, h: 2 } },
        ],
      }),
      mode: 'edit',
    });
    deck.mount(hostEl);
    (window as unknown as Record<string, unknown>).__p2TabsDeck = deck;
  });

  const tabsHost = page.locator('#p2-tabs-host');
  const tab1 = tabsHost.locator('[data-pd-page-id="p1"]');
  const tab2 = tabsHost.locator('[data-pd-page-id="p2"]');
  const tab3 = tabsHost.locator('[data-pd-page-id="p3"]');
  const panel = tabsHost.locator('.pd-grid');

  await expect(tab1).toHaveAttribute('tabindex', '0');
  await expect(tab2).toHaveAttribute('tabindex', '-1');
  await expect(panel).toHaveAttribute('role', 'tabpanel');
  const tab1Id = await tab1.getAttribute('id');
  const panelId = await panel.getAttribute('id');
  await expect(tab1).toHaveAttribute('aria-controls', panelId ?? '');
  await expect(panel).toHaveAttribute('aria-labelledby', tab1Id ?? '');

  await tab1.focus();
  await page.keyboard.press('ArrowRight');
  await expect(tab2).toBeFocused();
  await expect(tab2).toHaveAttribute('aria-selected', 'true');
  await expect(tab2).toHaveAttribute('tabindex', '0');
  await expect(tab1).toHaveAttribute('tabindex', '-1');

  await page.keyboard.press('End');
  await expect(tab3).toBeFocused();
  await expect(tab3).toHaveAttribute('aria-selected', 'true');

  await page.keyboard.press('Home');
  await expect(tab1).toBeFocused();

  // Click activation keeps focus on clicked tab
  await tab2.click();
  await expect(tab2).toBeFocused();

  // Deleting active page restores focus to surviving active tab
  await page.evaluate(() => {
    (window as unknown as { __p2TabsDeck: { removePage: (id: string) => boolean } }).__p2TabsDeck.removePage('p2');
  });
  await expect(tab1).toBeFocused();
  await expect(tab1).toHaveAttribute('aria-selected', 'true');

  // 3. DK46: Duplicate -> undo clears selection & focuses surviving card; remove final card -> focuses + Add Widget
  await page.evaluate(() => {
    const d = (window as unknown as { __p2TabsDeck: { duplicateWidget: (id: string) => unknown; undo: () => boolean } }).__p2TabsDeck;
    d.duplicateWidget('w-p1');
    d.undo();
  });
  const selAfterUndo = await page.evaluate(() =>
    (window as unknown as { __p2TabsDeck: { getSelectedWidgetId: () => string | null } }).__p2TabsDeck.getSelectedWidgetId()
  );
  expect(selAfterUndo).toBeNull();
  await expect(tabsHost.locator('[data-widget-id="w-p1"]')).toBeFocused();

  await page.evaluate(() => {
    const d = (window as unknown as { __p2TabsDeck: { selectWidget: (id: string) => void; removeWidget: (id: string) => boolean; undo: () => boolean; redo: () => boolean } }).__p2TabsDeck;
    d.removeWidget('w-p1');
    d.undo();
    d.selectWidget('w-p1');
    d.redo();
  });
  await expect(tabsHost.locator('[data-pd-focus-key="add-widget"]')).toBeFocused();

  await page.evaluate(() => {
    (window as unknown as { __p2TabsDeck: { destroy: () => void } }).__p2TabsDeck.destroy();
    document.getElementById('p2-tabs-host')?.remove();
  });

  expect(errors).toEqual([]);
});
