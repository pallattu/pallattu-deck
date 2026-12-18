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
});
