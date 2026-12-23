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

test.describe('Coarse-pointer touch target expansion (UX4.2)', () => {
  test('expands interactive controls and resize handles under pointer: coarse while keeping desktop compact', async ({
    browser,
  }) => {
    const measure = async (ctxOptions: {
      viewport: { width: number; height: number };
      hasTouch: boolean;
      isMobile: boolean;
    }) => {
      const context = await browser.newContext(ctxOptions);
      const page = await context.newPage();
      const errors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
      });
      page.on('pageerror', (err) => errors.push(err.message));

      await page.goto(DEV_BASE);
      await page.waitForSelector('.pd-root');

      const data = await page.evaluate(async () => {
        const [{ Deck, createDefaultConfig }, { PallattuTable }, { PallattuChart }, { injectUiStyles }] =
          await Promise.all([
            import('/packages/deck/src/index.ts'),
            import('/packages/table/src/index.ts'),
            import('/packages/charts/src/index.ts'),
            import('/packages/ui/src/index.ts'),
          ]);

        injectUiStyles();
        const host = document.createElement('div');
        host.style.cssText =
          'position:fixed;inset:0;z-index:9999;background:var(--bg,#f8fafc);overflow:auto;padding:12px;';
        document.body.appendChild(host);

        const deckHost = document.createElement('div');
        host.appendChild(deckHost);
        const deck = new Deck({
          mode: 'edit',
          config: createDefaultConfig({
            title: 'Touch Check',
            widgets: [
              {
                id: 'w1',
                type: 'kpi',
                title: 'Revenue',
                position: { x: 0, y: 0, w: 6, h: 2 },
                datasetId: 'sales',
                options: { valueField: 'revenue', aggregation: 'sum' },
              },
            ],
          }),
          datasets: [{ id: 'sales', name: 'Sales', rows: [{ revenue: 100 }] }],
        });
        deck.mount(deckHost);

        const tableHost = document.createElement('div');
        tableHost.style.cssText = 'height:240px;margin-top:12px;';
        host.appendChild(tableHost);
        const table = new PallattuTable(tableHost, {
          rows: [{ id: '1', name: 'Alpha', amount: 100 }],
          columns: [
            { key: 'name', label: 'Name' },
            { key: 'amount', label: 'Amount' },
          ],
          searchable: true,
          pagination: { pageSize: 10 },
        });

        const chartHost = document.createElement('div');
        chartHost.style.cssText = 'height:220px;margin-top:12px;';
        host.appendChild(chartHost);
        const chart = new PallattuChart(chartHost, {
          type: 'bar',
          data: [
            { label: 'Q1', values: { rev: 120 } },
            { label: 'Q2', values: { rev: 180 } },
          ],
          series: [{ key: 'rev', label: 'Revenue' }],
          interactiveZoom: true,
          initialState: { viewport: { start: 0, end: 0.5 } },
        });

        const uiBtn = document.createElement('button');
        uiBtn.type = 'button';
        uiBtn.className = 'pui-btn';
        uiBtn.textContent = 'UI Action';
        const uiWrap = document.createElement('div');
        uiWrap.className = 'pui-surface';
        uiWrap.appendChild(uiBtn);
        host.appendChild(uiWrap);

        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

        const deckBtn = deckHost.querySelector<HTMLElement>('.pd-btn')!;
        const deckResize = deckHost.querySelector<HTMLElement>('.pd-widget-resize')!;
        const tableColResize = tableHost.querySelector<HTMLElement>('.pt-col-resize-handle')!;
        const tablePageBtn = tableHost.querySelector<HTMLElement>('[data-pt-pagination] button')!;
        const chartOverlayBtn = chartHost.querySelector<HTMLElement>('[data-pc-reset-zoom]')!;

        const res = {
          coarse: window.matchMedia('(pointer: coarse)').matches,
          deckBtnHeight: deckBtn.getBoundingClientRect().height,
          deckResizeWidth: deckResize.getBoundingClientRect().width,
          deckResizeHeight: deckResize.getBoundingClientRect().height,
          tableColResizeWidth: tableColResize.getBoundingClientRect().width,
          tablePageBtnHeight: tablePageBtn.getBoundingClientRect().height,
          chartOverlayBtnHeight: chartOverlayBtn.getBoundingClientRect().height,
          uiBtnHeight: uiBtn.getBoundingClientRect().height,
        };

        deck.destroy();
        table.destroy();
        chart.destroy();
        host.remove();
        return res;
      });

      await context.close();
      expect(errors).toEqual([]);
      return data;
    };

    const mobile = await measure({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const desktop = await measure({
      viewport: { width: 1280, height: 800 },
      hasTouch: false,
      isMobile: false,
    });

    expect(mobile.coarse).toBe(true);
    expect(mobile.deckBtnHeight).toBeGreaterThanOrEqual(40);
    expect(mobile.deckResizeWidth).toBeGreaterThanOrEqual(40);
    expect(mobile.deckResizeHeight).toBeGreaterThanOrEqual(40);
    expect(mobile.tableColResizeWidth).toBeGreaterThanOrEqual(20);
    expect(mobile.tablePageBtnHeight).toBeGreaterThanOrEqual(40);
    expect(mobile.chartOverlayBtnHeight).toBeGreaterThanOrEqual(40);
    expect(mobile.uiBtnHeight).toBeGreaterThanOrEqual(40);

    expect(desktop.coarse).toBe(false);
    expect(desktop.deckResizeWidth).toBeLessThan(24);
    expect(desktop.tableColResizeWidth).toBeLessThan(12);
    expect(desktop.tablePageBtnHeight).toBeLessThan(40);
    expect(desktop.uiBtnHeight).toBeLessThan(40);
  });
});
