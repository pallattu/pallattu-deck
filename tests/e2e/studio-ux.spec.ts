import { expect, test } from '@playwright/test';

const DEV_BASE = 'http://127.0.0.1:4173';

test.describe('Studio UX improvements (UX2)', () => {
  test('UX2.1: visual widget picker filters, navigates by keyboard, inserts onto active page, and respects capabilities', async ({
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
      const { Deck, createDefaultConfig } = await import('/packages/deck/src/index.ts');
      const host = document.createElement('div');
      host.id = 'ux21-host';
      host.style.cssText = 'position:fixed;inset:0;background:var(--bg);z-index:9999;padding:16px;overflow:auto;';
      document.body.appendChild(host);

      const deck = new Deck({
        mode: 'edit',
        config: createDefaultConfig({
          title: 'UX2.1 Picker Check',
          pages: [
            { id: 'p1', title: 'Overview' },
            { id: 'p2', title: 'Details' },
          ],
          activePageId: 'p2',
          widgets: [],
        }),
        datasets: [
          {
            id: 'sales',
            name: 'Sales',
            rows: [
              { region: 'North', revenue: 120 },
              { region: 'South', revenue: 80 },
            ],
          },
        ],
        capabilities: {
          allowEdit: true,
          allowedWidgetTypes: ['kpi', 'chart', 'text'],
        },
      });
      deck.mount(host);
      (window as unknown as Record<string, unknown>).__ux21Deck = deck;
    });

    const host = page.locator('#ux21-host');
    const trigger = host.locator('[data-pd-focus-key="add-widget"]');
    await trigger.click();

    const popover = host.locator('[data-pd-widget-picker-popover="true"]');
    await expect(popover).toBeVisible();
    await expect(host.locator('[data-pd-widget-picker-item]')).toHaveCount(3);
    await expect(host.locator('[data-pd-widget-picker-item="table"]')).toHaveCount(0);

    // Escape closes popover and restores focus to trigger
    await page.keyboard.press('Escape');
    await expect(popover).toBeHidden();
    await expect(trigger).toBeFocused();

    // Open with ArrowDown, filter to "note", navigate to Text card with ArrowDown, insert with Enter
    await trigger.press('ArrowDown');
    const search = host.locator('[data-pd-widget-picker-search="true"]');
    await expect(search).toBeFocused();
    await search.fill('note');
    await expect(host.locator('[data-pd-widget-picker-item="text"]')).toBeVisible();
    await expect(host.locator('[data-pd-widget-picker-item="kpi"]')).toBeHidden();
    await search.press('ArrowDown');
    await expect(host.locator('[data-pd-widget-picker-item="text"]')).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(popover).toBeHidden();
    await expect(host.locator('section.pd-widget')).toHaveCount(1);

    const addedPageId = await page.evaluate(() => {
      const deck = (window as unknown as Record<string, { exportConfig: () => { widgets: Array<{ pageId?: string }> }; destroy: () => void }>).__ux21Deck!;
      const pid = deck.exportConfig().widgets[0]?.pageId ?? null;
      deck.destroy();
      document.getElementById('ux21-host')?.remove();
      return pid;
    });
    expect(addedPageId).toBe('p2');
    expect(errors).toEqual([]);
  });

  test('UX2.2: Studio Inspector organizes controls into keyboard-accessible tabs and preserves active tab across updates', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    await page.locator('[data-pd-focus-key="mode"]').click();
    await page.locator('.pd-widget-header').first().click();

    const inspector = page.locator('.pd-inspector');
    await expect(inspector).toBeVisible();
    const dataTab = inspector.locator('[data-pd-inspector-tab="data"]');
    const styleTab = inspector.locator('[data-pd-inspector-tab="style"]');
    const interTab = inspector.locator('[data-pd-inspector-tab="interactions"]');

    await expect(dataTab).toHaveAttribute('aria-selected', 'true');
    await expect(inspector.locator('[data-pd-inspector-panel="data"]')).toBeVisible();
    await expect(inspector.locator('[data-pd-inspector-panel="style"]')).toBeHidden();

    // Keyboard ArrowRight / End / Home navigation
    await dataTab.focus();
    await page.keyboard.press('ArrowRight');
    await expect(styleTab).toBeFocused();
    await expect(styleTab).toHaveAttribute('aria-selected', 'true');
    await expect(inspector.locator('[data-pd-inspector-panel="style"]')).toBeVisible();

    await page.keyboard.press('End');
    await expect(interTab).toBeFocused();
    await expect(interTab).toHaveAttribute('aria-selected', 'true');

    await page.keyboard.press('ArrowLeft');
    await expect(styleTab).toBeFocused();
    await expect(styleTab).toHaveAttribute('aria-selected', 'true');

    // Editing title keeps Style tab active after re-render
    const titleInput = inspector.locator('.pd-inspector-title-bar input[type="text"]');
    await titleInput.fill('Updated KPI Title');
    await titleInput.dispatchEvent('change');
    await expect(styleTab).toHaveAttribute('aria-selected', 'true');

    // Closing and reopening inspector resets tab to Data
    await inspector.locator('.pd-inspector-close').click();
    await expect(inspector).toBeHidden();
    await page.locator('.pd-widget-header').first().click();
    await expect(inspector.locator('[data-pd-inspector-tab="data"]')).toHaveAttribute('aria-selected', 'true');
    expect(errors).toEqual([]);
  });

  test('UX2.3: toolbar separates chrome, edit band with contextual actions, and active filter strip', async ({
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
      const { Deck, createDefaultConfig } = await import('/packages/deck/src/index.ts');
      const host = document.createElement('div');
      host.id = 'ux23-host';
      host.style.cssText = 'position:fixed;inset:0;background:var(--bg);z-index:9999;padding:16px;overflow:auto;';
      document.body.appendChild(host);

      const deck = new Deck({
        mode: 'edit',
        config: createDefaultConfig({
          title: 'UX2.3 Toolbar Bands',
          filters: [
            { field: 'region', operator: 'eq', value: 'North' },
            { field: 'segment', operator: 'eq', value: 'Enterprise' },
            { field: 'channel', operator: 'eq', value: 'Direct' },
            { field: 'tier', operator: 'eq', value: 'Gold' },
            { field: 'quarter', operator: 'eq', value: 'Q4' },
          ],
          widgets: [
            {
              id: 'w1',
              type: 'text',
              title: 'Summary Note',
              position: { x: 0, y: 0, w: 6, h: 2 },
              options: { content: 'Hello' },
            },
          ],
        }),
      });
      deck.mount(host);
      (window as unknown as Record<string, unknown>).__ux23Deck = deck;
    });

    const host = page.locator('#ux23-host');
    await expect(host.locator('[data-pd-toolbar-chrome="true"]')).toBeVisible();
    await expect(host.locator('[data-pd-toolbar-edit-band="true"]')).toBeVisible();
    await expect(host.locator('[data-pd-toolbar-filter-strip="true"]')).toBeVisible();
    await expect(host.locator('.pd-filter-pill')).toHaveCount(5);

    // Selecting a widget shows contextual Duplicate / Expand / Delete actions
    await expect(host.locator('[data-pd-toolbar-selection="true"]')).toHaveCount(0);
    await host.locator('[data-widget-id="w1"] .pd-widget-header').click();
    const selBar = host.locator('[data-pd-toolbar-selection="true"]');
    await expect(selBar).toBeVisible();
    await expect(selBar).toContainText('Summary Note');

    // Duplicate works from contextual toolbar
    await selBar.locator('[data-pd-toolbar-action="duplicate"]').click();
    await expect(host.locator('section.pd-widget')).toHaveCount(2);

    // Delete works from contextual toolbar
    await selBar.locator('[data-pd-toolbar-action="delete"]').click();
    await expect(host.locator('section.pd-widget')).toHaveCount(1);

    // Removing a single filter chip removes only that filter
    await host.locator('[data-pd-filter-remove-index="2"]').click();
    await expect(host.locator('.pd-filter-pill')).toHaveCount(4);
    await expect(host.locator('[data-pd-toolbar-filter-strip="true"]')).not.toContainText('channel: Direct');
    await expect(host.locator('[data-pd-toolbar-filter-strip="true"]')).toContainText('region: North');

    await page.evaluate(() => {
      const deck = (window as unknown as Record<string, { destroy: () => void }>).__ux23Deck!;
      deck.destroy();
      document.getElementById('ux23-host')?.remove();
    });
    expect(errors).toEqual([]);
  });
});
