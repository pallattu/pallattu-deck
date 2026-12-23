import { expect, test } from '@playwright/test';

const DEV_BASE = 'http://127.0.0.1:4173';

test.describe('Embedded container queries (UX4.1)', () => {
  test('Table, Charts, Deck, Forms, and AppShell adapt to narrow containers inside a 1440px viewport', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const metrics = await page.evaluate(async () => {
      const [{ Deck, createDefaultConfig }, { PallattuTable }, { PallattuChart }, { AppShell }, { Form }] =
        await Promise.all([
          import('/packages/deck/src/index.ts'),
          import('/packages/table/src/index.ts'),
          import('/packages/charts/src/index.ts'),
          import('/packages/ui/src/index.ts'),
          import('/packages/forms/src/index.ts'),
        ]);

      const overlay = document.createElement('div');
      overlay.id = 'ux41-overlay';
      overlay.style.cssText =
        'position:fixed;inset:0;z-index:9999;background:var(--bg,#f8fafc);overflow:auto;padding:16px;display:flex;flex-direction:column;gap:20px;';
      document.body.appendChild(overlay);

      // 1. Narrow Deck (600px wide) with open inspector
      const deckHost = document.createElement('div');
      deckHost.id = 'ux41-deck';
      deckHost.style.cssText = 'width:600px;height:620px;border:1px solid #94a3b8;';
      overlay.appendChild(deckHost);

      const deck = new Deck({
        mode: 'edit',
        config: createDefaultConfig({
          title: 'Narrow Embed Deck',
          widgets: [
            {
              id: 'w1',
              type: 'chart',
              title: 'Revenue',
              position: { x: 0, y: 0, w: 12, h: 4 },
              datasetId: 'sales',
              options: {
                chartType: 'bar',
                categoryField: 'region',
                valueField: 'revenue',
              },
            },
          ],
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
      });
      deck.mount(deckHost);

      const widgetEl = deckHost.querySelector<HTMLElement>('[data-widget-id="w1"]');
      widgetEl?.click();

      // 2. Narrow Table (400px wide)
      const tableHost = document.createElement('div');
      tableHost.id = 'ux41-table';
      tableHost.style.cssText = 'width:400px;height:280px;';
      overlay.appendChild(tableHost);
      const table = new PallattuTable(tableHost, {
        rows: [
          { id: '1', name: 'Alpha', amount: 100 },
          { id: '2', name: 'Beta', amount: 250 },
        ],
        columns: [
          { key: 'name', label: 'Name' },
          { key: 'amount', label: 'Amount', valueFormat: 'currency' },
        ],
        searchable: true,
        pagination: { pageSize: 10 },
      });

      // 3. Narrow Chart (340px wide)
      const chartHost = document.createElement('div');
      chartHost.id = 'ux41-chart';
      chartHost.style.cssText = 'width:340px;height:260px;';
      overlay.appendChild(chartHost);
      const chart = new PallattuChart(chartHost, {
        type: 'bar',
        data: [
          { label: 'Q1', values: { rev: 120, cost: 80 } },
          { label: 'Q2', values: { rev: 180, cost: 110 } },
        ],
        series: [
          { key: 'rev', label: 'Revenue' },
          { key: 'cost', label: 'Cost' },
        ],
        showLegend: true,
      });

      // 4. Narrow AppShell (560px wide)
      const shellHost = document.createElement('div');
      shellHost.id = 'ux41-shell';
      shellHost.style.cssText = 'width:560px;height:420px;';
      overlay.appendChild(shellHost);
      const shell = new AppShell(shellHost, {
        brandTitle: 'Ops Portal',
        navGroups: [
          {
            id: 'main',
            label: 'Main',
            items: [{ id: 'overview', label: 'Overview', href: '#overview', active: true }],
          },
        ],
        contentHtml: '<p>Dashboard body</p>',
      });

      // 5. Narrow Form (420px wide)
      const formHost = document.createElement('div');
      formHost.id = 'ux41-form';
      formHost.style.cssText = 'width:420px;';
      overlay.appendChild(formHost);
      const form = new Form(formHost, {
        schema: {
          title: 'Quick Request',
          steps: [
            {
              id: 'step1',
              title: 'Details',
              fields: [
                { name: 'name', type: 'text', label: 'Name', required: true },
                { name: 'note', type: 'textarea', label: 'Note' },
              ],
            },
          ],
        },
      });

      // Wait one animation frame for layout settlement
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

      const workspace = deckHost.querySelector<HTMLElement>('.pd-workspace')!;
      const inspector = deckHost.querySelector<HTMLElement>('.pd-inspector')!;
      const tableControls = tableHost.querySelector<HTMLElement>('.pt-table-controls')!;
      const chartLegend = chartHost.querySelector<HTMLElement>('.pc-chart-legend')!;
      const shellMobileBtn = shellHost.querySelector<HTMLElement>('.pui-shell-mobile-btn')!;
      const formFooter = formHost.querySelector<HTMLElement>('.pfm-footer')!;

      const result = {
        viewportWidth: window.innerWidth,
        deckWorkspaceDir: getComputedStyle(workspace).flexDirection,
        inspectorWidth: inspector.getBoundingClientRect().width,
        tableControlsDir: getComputedStyle(tableControls).flexDirection,
        chartLegendJustify: getComputedStyle(chartLegend).justifyContent,
        chartLegendFontSize: getComputedStyle(chartLegend).fontSize,
        shellMobileBtnDisplay: getComputedStyle(shellMobileBtn).display,
        formFooterDir: getComputedStyle(formFooter).flexDirection,
      };

      // Verify expanding a widget works inside container-type: inline-size .pd-root
      const expandBtn = deckHost.querySelector<HTMLButtonElement>('.pd-widget-expand');
      expandBtn?.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const expandedEl = deckHost.querySelector<HTMLElement>('.pd-widget-expanded');
      const expandedRect = expandedEl?.getBoundingClientRect() ?? null;
      const deckRect = deckHost.getBoundingClientRect();

      deck.destroy();
      table.destroy();
      chart.destroy();
      shell.destroy();
      form.destroy();
      overlay.remove();

      return {
        ...result,
        expandedRect: expandedRect
          ? {
              width: expandedRect.width,
              height: expandedRect.height,
            }
          : null,
        deckWidth: deckRect.width,
      };
    });

    expect(metrics.viewportWidth).toBe(1440);
    expect(metrics.deckWorkspaceDir).toBe('column');
    expect(metrics.inspectorWidth).toBeGreaterThanOrEqual(580);
    expect(metrics.tableControlsDir).toBe('column');
    expect(metrics.chartLegendJustify).not.toBe('center');
    expect(metrics.chartLegendFontSize).toBe('11px');
    expect(metrics.shellMobileBtnDisplay).not.toBe('none');
    expect(metrics.formFooterDir).toBe('column');
    expect(metrics.expandedRect).not.toBeNull();
    expect(metrics.expandedRect!.width).toBeGreaterThan(1000);
    expect(errors).toEqual([]);
  });
});
