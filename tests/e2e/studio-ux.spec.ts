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
});
