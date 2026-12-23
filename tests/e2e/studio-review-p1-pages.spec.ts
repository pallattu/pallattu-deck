import { expect, test } from '@playwright/test';

const PACKED_BASE = 'http://127.0.0.1:4179';

test('Deck review P1 (DK09-DK18): active-page add, page isolation, expansion cleanup, section visibility, narrow toggle focus, and guarded parameter delete', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto(`${PACKED_BASE}/studio.html`);

  const result = await page.evaluate(async () => {
    const { Deck, createDefaultConfig, parseDeckConfig, serializeDeckConfig } = await import(
      '@pallattu/deck'
    );

    const host = document.createElement('div');
    host.style.width = '1100px';
    host.style.height = '720px';
    document.body.appendChild(host);

    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk-pages-e2e',
        pages: [
          { id: 'p1', title: 'Page 1' },
          { id: 'p2', title: 'Page 2' },
        ],
        activePageId: 'p2',
        widgets: [
          {
            id: 'w1',
            type: 'text',
            title: 'Page 1 Card',
            pageId: 'p1',
            position: { x: 0, y: 0, w: 6, h: 2 },
            options: { content: 'p1' },
          },
        ],
      }),
      mode: 'edit',
      datasets: [{ id: 'orders', rows: [{ region: 'NA', amount: 100 }] }],
    });
    deck.mount(host);

    // 1. DK09: Add Widget picker on Page 2 assigns pageId: 'p2'
    host.querySelector<HTMLButtonElement>('[data-pd-widget-picker-trigger="true"]')?.click();
    host.querySelector<HTMLButtonElement>('[data-pd-widget-picker-item="table"]')?.click();
    const addedTable = deck.exportConfig().widgets.find((w) => w.type === 'table');
    const addedTablePage = addedTable?.pageId;
    const tablesVisibleOnP2 = host.querySelectorAll('section.pd-widget').length;

    // 2. DK11 + DK12: select & expand widget on p1, switch to empty p3 -> clears inspector and removes backdrop
    deck.addPage('Page 3');
    deck.setActivePage('p1');
    deck.selectWidget('w1');
    deck.toggleExpandWidget('w1');
    const hadBackdrop = Boolean(host.querySelector('.pd-expand-backdrop'));
    const hadInspectorDelete = Boolean(host.querySelector('.pd-inspector [data-pd-delete]'));
    deck.setActivePage('p3' === deck.exportConfig().pages?.[2]?.id ? 'p3' : deck.exportConfig().pages![2]!.id);
    const hasBackdropAfterSwitch = Boolean(host.querySelector('.pd-expand-backdrop'));
    const inspectorTextAfterSwitch =
      host.querySelector('.pd-inspector')?.textContent?.trim() ?? '';
    const selectedAfterSwitch = deck.getSelectedWidgetId();

    // 3. DK13: section visibility applies to desktop, narrow, and mixed ungrouped content
    deck.setMode('view');
    deck.loadConfig(
      createDefaultConfig({
        id: 'dk13-e2e',
        parameters: [{ id: 'showSec', label: 'Show Section', type: 'boolean', defaultValue: false }],
        sections: [
          {
            id: 'sec-hidden',
            title: 'Conditional Section',
            collapsible: true,
            visibleWhen: { parameterId: 'showSec', operator: 'isTrue' },
          },
        ],
        widgets: [
          {
            id: 'w-sec',
            type: 'table',
            title: 'Secret Table',
            sectionId: 'sec-hidden',
            datasetId: 'orders',
            position: { x: 0, y: 0, w: 6, h: 3 },
          },
          {
            id: 'w-free',
            type: 'text',
            title: 'Ungrouped Note',
            position: { x: 6, y: 0, w: 6, h: 2 },
            options: { content: 'always visible' },
          },
        ],
      })
    );
    const desktopVisibleIds = Array.from(host.querySelectorAll('section.pd-widget')).map((el) =>
      el.getAttribute('data-widget-id')
    );
    deck.setLayoutViewport('narrow');
    const narrowVisibleIds = Array.from(host.querySelectorAll('section.pd-widget')).map((el) =>
      el.getAttribute('data-widget-id')
    );

    // 4. DK14: collapse section in View, switch to narrow -> widget stays hidden with accessible toggle; reopen keeps focus on toggle
    deck.setParameterValue('showSec', true);
    deck.setLayoutViewport('desktop');
    deck.toggleSectionCollapsed('sec-hidden');
    const collapsedDesktopCount = host.querySelectorAll('[data-widget-id="w-sec"]').length;
    deck.setLayoutViewport('narrow');
    const collapsedNarrowCount = host.querySelectorAll('[data-widget-id="w-sec"]').length;
    const toggleBtn = host.querySelector<HTMLButtonElement>('[data-pd-section-toggle="sec-hidden"]');
    toggleBtn?.focus();
    toggleBtn?.click();
    const reopenedNarrowCount = host.querySelectorAll('[data-widget-id="w-sec"]').length;
    const activeAfterToggle = document.activeElement?.getAttribute('data-pd-section-toggle');

    // 5. DK18: parameter bar displays accessible alert when blocking deletion of referenced parameter
    deck.setMode('edit');
    const rmParamBtn = host.querySelector<HTMLButtonElement>('[data-pd-param-remove="showSec"]');
    rmParamBtn?.click();
    const paramAlert = host.querySelector('.pd-param-error[role="alert"]')?.textContent?.trim() ?? '';

    // 6. DK15: serialize and reopen after page delete
    deck.loadConfig(
      createDefaultConfig({
        id: 'dk15-e2e',
        pages: [
          { id: 'pa', title: 'A' },
          { id: 'pb', title: 'B' },
        ],
        sections: [{ id: 'sb', title: 'Sec B', pageId: 'pb' }],
        widgets: [
          { id: 'wa', type: 'text', title: 'WA', position: { x: 0, y: 0, w: 6, h: 2 } },
          { id: 'wb', type: 'text', title: 'WB', pageId: 'pb', position: { x: 0, y: 0, w: 6, h: 2 } },
        ],
        actions: [
          { id: 'ab', sourceWidgetId: 'wb', trigger: 'select', kind: 'navigatePage', targetPageId: 'pa' },
        ],
      })
    );
    deck.removePage('pb');
    const reopenedValid = parseDeckConfig(serializeDeckConfig(deck.exportConfig())).widgets.map(
      (w) => w.id
    );

    deck.destroy();
    host.remove();

    return {
      addedTablePage,
      tablesVisibleOnP2,
      hadBackdrop,
      hadInspectorDelete,
      hasBackdropAfterSwitch,
      inspectorTextAfterSwitch,
      selectedAfterSwitch,
      desktopVisibleIds,
      narrowVisibleIds,
      collapsedDesktopCount,
      collapsedNarrowCount,
      reopenedNarrowCount,
      activeAfterToggle,
      paramAlert,
      reopenedValid,
    };
  });

  expect(result.addedTablePage).toBe('p2');
  expect(result.tablesVisibleOnP2).toBe(1);
  expect(result.hadBackdrop).toBe(true);
  expect(result.hasBackdropAfterSwitch).toBe(false);
  expect(result.selectedAfterSwitch).toBeNull();
  expect(result.inspectorTextAfterSwitch).not.toContain('Page 1 Card');
  expect(result.desktopVisibleIds).toEqual(['w-free']);
  expect(result.narrowVisibleIds).toEqual(['w-free']);
  expect(result.collapsedDesktopCount).toBe(0);
  expect(result.collapsedNarrowCount).toBe(0);
  expect(result.reopenedNarrowCount).toBe(1);
  expect(result.activeAfterToggle).toBe('sec-hidden');
  expect(result.paramAlert).toContain('Cannot remove parameter "showSec"');
  expect(result.reopenedValid).toEqual(['wa']);
  expect(errors).toEqual([]);
});
