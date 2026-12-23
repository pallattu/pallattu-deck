import { expect, test } from '@playwright/test';

const DEV_BASE = 'http://127.0.0.1:4173';

test('UX3.4: scroll-activated sticky shadows and contextual bulk-action bar', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto(DEV_BASE);
  await page.waitForSelector('.pd-root');

  await page.evaluate(async () => {
    const { Table } = await import('/packages/table/src/index.ts');
    const host = document.createElement('div');
    host.id = 'ux34-host';
    host.style.cssText =
      'position:fixed;left:16px;top:16px;width:460px;height:280px;z-index:9999;background:#fff;padding:12px;border:1px solid #cbd5e1;';
    document.body.appendChild(host);

    const rows = Array.from({ length: 20 }, (_, i) => ({
      id: `R${i + 1}`,
      name: `Account ${i + 1}`,
      region: i % 2 === 0 ? 'North' : 'South',
      owner: `Owner ${i + 1}`,
      tier: 'Enterprise',
      arr: (i + 1) * 1000,
    }));

    const table = new Table(host, {
      rows,
      rowKey: 'id',
      selectable: 'multiple',
      columns: [
        { key: 'name', label: 'Name', width: 140, pinned: 'left' },
        { key: 'region', label: 'Region', width: 140 },
        { key: 'owner', label: 'Owner', width: 160 },
        { key: 'tier', label: 'Tier', width: 140 },
        { key: 'arr', label: 'ARR', width: 120, pinned: 'right', valueFormat: 'currency' },
      ],
      bulkActions: [
        {
          id: 'approve',
          label: 'Approve',
          tone: 'primary',
          onAction: (ctx: { selectedRowKeys: string[]; selectedCount: number }) => {
            (window as unknown as Record<string, unknown>).__ux34BulkPayload = ctx;
          },
        },
      ],
    });
    (window as unknown as Record<string, unknown>).__ux34Table = table;
  });

  const host = page.locator('#ux34-host');
  const scroller = host.locator('.pt-table-scroller');

  // Initial state: right overflow exists, no top or start scroll yet
  await expect(scroller).not.toHaveAttribute('data-pt-scroll-top', 'true');
  await expect(scroller).not.toHaveAttribute('data-pt-scroll-start', 'true');
  await expect(scroller).toHaveAttribute('data-pt-scroll-end', 'true');
  await expect(host.locator('[data-pt-pin-edge="start"]').first()).toBeVisible();
  await expect(host.locator('[data-pt-pin-edge="end"]').first()).toBeVisible();

  // Scroll right and down: top and start shadows activate
  await scroller.evaluate((el) => {
    el.scrollLeft = 100;
    el.scrollTop = 80;
    el.dispatchEvent(new Event('scroll'));
  });
  await expect(scroller).toHaveAttribute('data-pt-scroll-top', 'true');
  await expect(scroller).toHaveAttribute('data-pt-scroll-start', 'true');

  // Scroll to far right: end shadow clears
  await scroller.evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
    el.dispatchEvent(new Event('scroll'));
  });
  await expect(scroller).not.toHaveAttribute('data-pt-scroll-end', 'true');

  // Bulk-action bar: hidden at 0 and 1 selected, visible at 2+
  const bulkBar = host.locator('[data-pt-bulk-bar="true"]');
  await expect(bulkBar).toBeHidden();

  await page.evaluate(() => {
    (window as unknown as Record<string, { setSelectedRowKeys: (k: string[]) => void }>).__ux34Table!.setSelectedRowKeys(['R1']);
  });
  await expect(bulkBar).toBeHidden();

  await page.evaluate(() => {
    (window as unknown as Record<string, { setSelectedRowKeys: (k: string[]) => void }>).__ux34Table!.setSelectedRowKeys(['R1', 'R2']);
  });
  await expect(bulkBar).toBeVisible();
  await expect(bulkBar).toContainText('2 selected');

  await bulkBar.locator('[data-pt-bulk-action="approve"]').click();
  const payload = await page.evaluate(
    () => (window as unknown as Record<string, { selectedRowKeys: string[]; selectedCount: number }>).__ux34BulkPayload
  );
  expect(payload?.selectedCount).toBe(2);
  expect(payload?.selectedRowKeys).toEqual(['R1', 'R2']);

  await bulkBar.locator('[data-pt-bulk-clear="true"]').click();
  await expect(bulkBar).toBeHidden();

  await page.evaluate(() => {
    (window as unknown as Record<string, { destroy: () => void }>).__ux34Table!.destroy();
    document.getElementById('ux34-host')?.remove();
  });
  expect(errors).toEqual([]);
});
