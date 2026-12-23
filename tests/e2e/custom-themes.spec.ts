import { expect, test } from '@playwright/test';

const DEV_BASE = 'http://127.0.0.1:4173';

test.describe('Custom Themes across Table, Charts, Studio, and Demo', () => {
  test('applies custom theme tokens, brand palettes, and density across all products', async ({
    page,
  }) => {
    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const [{ PallattuTable }, { PallattuChart }, { PallattuDeck, registerTheme }] =
        await Promise.all([
          import('/packages/table/src/index.ts'),
          import('/packages/charts/src/index.ts'),
          import('/packages/deck/src/index.ts'),
        ]);

      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:0;top:0;width:800px;background:#fff;z-index:9999;';
      document.body.appendChild(host);

      // 1. Standalone Table with theme tokens and compact density
      const tableEl = document.createElement('div');
      tableEl.style.height = '220px';
      host.appendChild(tableEl);
      const table = new PallattuTable(tableEl, {
        rows: [
          { id: '1', name: 'Alpha', amount: 120 },
          { id: '2', name: 'Beta', amount: 240 },
        ],
        density: 'compact',
        theme: {
          accent: '#059669',
          fontFamily: 'Georgia, serif',
        },
      });
      const tableRoot = tableEl.querySelector<HTMLElement>('.pt-table-root')!;
      const compactDensity = tableRoot.dataset.density;
      const tableAccent = tableRoot.style.getPropertyValue('--pd-accent');
      const compactRowHeight =
        tableEl.querySelector<HTMLElement>('[role="row"][aria-rowindex="2"]')?.style.height ?? '';

      table.update({
        rows: [
          { id: '1', name: 'Alpha', amount: 120 },
          { id: '2', name: 'Beta', amount: 240 },
        ],
        density: 'spacious',
        theme: { accent: '#c2410c' },
      });
      const spaciousRowHeight =
        tableEl.querySelector<HTMLElement>('[role="row"][aria-rowindex="2"]')?.style.height ?? '';
      const updatedTableAccent = tableRoot.style.getPropertyValue('--pd-accent');

      // 2. Standalone Chart inheriting --pd-chart-1 CSS palette
      const chartWrap = document.createElement('div');
      chartWrap.style.cssText = 'width:400px;height:220px;--pd-chart-1:#059669;--pd-chart-2:#0d9488;';
      host.appendChild(chartWrap);
      const chart = new PallattuChart(chartWrap, {
        type: 'bar',
        xField: 'q',
        yField: 'v',
        data: [
          { q: 'Q1', v: 10 },
          { q: 'Q2', v: 20 },
        ],
      });
      const firstBarFill = chartWrap.querySelector('svg rect[fill]')?.getAttribute('fill');

      // Update CSS palette and re-render
      chartWrap.style.setProperty('--pd-chart-1', '#c2410c');
      chart.resize();
      const updatedBarFill = chartWrap
        .querySelector('svg rect[fill]')
        ?.getAttribute('fill');

      // 3. Studio Deck with registerTheme + setTheme + setDensity
      registerTheme({
        name: 'e2e-emerald',
        base: 'dark',
        density: 'compact',
        tokens: {
          accent: '#10b981',
          chartColors: ['#10b981', '#38bdf8'],
        },
      });
      const deckEl = document.createElement('div');
      deckEl.style.width = '760px';
      host.appendChild(deckEl);
      const deck = new PallattuDeck({ theme: 'e2e-emerald' }).mount(deckEl);
      const deckRoot = deckEl.querySelector<HTMLElement>('.pd-root')!;
      const deckBase = deckRoot.dataset.theme;
      const deckThemeName = deckRoot.dataset.themeName;
      const deckDensity = deckRoot.dataset.density;
      const deckAccent = deckRoot.style.getPropertyValue('--pd-accent');
      const deckChart1 = deckRoot.style.getPropertyValue('--pd-chart-1');

      table.destroy();
      chart.destroy();
      deck.destroy();
      host.remove();

      return {
        compactDensity,
        tableAccent,
        compactRowHeight,
        spaciousRowHeight,
        updatedTableAccent,
        firstBarFill,
        updatedBarFill,
        deckBase,
        deckThemeName,
        deckDensity,
        deckAccent,
        deckChart1,
      };
    });

    expect(result.compactDensity).toBe('compact');
    expect(result.tableAccent).toBe('#059669');
    expect(result.compactRowHeight).toBe('30px');
    expect(result.spaciousRowHeight).toBe('44px');
    expect(result.updatedTableAccent).toBe('#c2410c');
    expect(result.firstBarFill).toBe('#059669');
    expect(result.updatedBarFill).toBe('#c2410c');
    expect(result.deckBase).toBe('dark');
    expect(result.deckThemeName).toBe('e2e-emerald');
    expect(result.deckDensity).toBe('compact');
    expect(result.deckAccent).toBe('#10b981');
    expect(result.deckChart1).toBe('#10b981');
  });

  test('demo brand theme switcher updates studio and root tokens', async ({ page }) => {
    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const brandSelect = page.locator('#select-brand-theme');
    await brandSelect.selectOption('emerald');

    await expect(page.locator('#deck-mount .pd-root')).toHaveAttribute(
      'data-theme-name',
      'emerald-light'
    );
    const rootAccent = await page.evaluate(() =>
      document.documentElement.style.getPropertyValue('--pd-accent')
    );
    expect(rootAccent).toBe('#059669');

    // Toggle dark mode while keeping emerald brand active
    await page.locator('#btn-toggle-theme').click();
    await expect(page.locator('#deck-mount .pd-root')).toHaveAttribute(
      'data-theme-name',
      'emerald-dark'
    );
    await expect(page.locator('#deck-mount .pd-root')).toHaveAttribute('data-theme', 'dark');
  });

  test('host CSS cleanly overrides @layer pallattu defaults and shadow roots receive styles', async ({
    page,
  }) => {
    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const [{ Table }, { Chart }] = await Promise.all([
        import('/packages/table/src/index.ts'),
        import('/packages/charts/src/index.ts'),
      ]);

      const overrideStyle = document.createElement('style');
      overrideStyle.textContent = `
        .pt-table-scroller { border-radius: 16px; }
        .pc-chart-legend { gap: 20px; }
      `;
      document.head.appendChild(overrideStyle);

      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:0;top:0;width:640px;background:#fff;z-index:9999;';
      document.body.appendChild(host);

      const tableEl = document.createElement('div');
      tableEl.style.height = '180px';
      host.appendChild(tableEl);
      const table = new Table(tableEl, {
        rows: [{ id: '1', name: 'Alpha', amount: 120 }],
      });

      const chartEl = document.createElement('div');
      chartEl.style.cssText = 'width:400px;height:180px;';
      host.appendChild(chartEl);
      const chart = new Chart(chartEl, {
        type: 'bar',
        xField: 'q',
        yField: 'v',
        data: [{ q: 'Q1', v: 10 }],
      });

      const tableRadius = getComputedStyle(tableEl.querySelector('.pt-table-scroller')!).borderRadius;
      const chartLegendGap = getComputedStyle(chartEl.querySelector('.pc-chart-legend')!).gap;
      const docTableStyleCount = document.head.querySelectorAll('style[data-pt-base-styles="true"]').length;
      const docChartStyleCount = document.head.querySelectorAll('style[data-pc-base-styles="true"]').length;

      // Shadow DOM injection verification
      const shadowHost = document.createElement('div');
      host.appendChild(shadowHost);
      const shadow = shadowHost.attachShadow({ mode: 'open' });
      const sTableEl = document.createElement('div');
      sTableEl.style.height = '120px';
      const sChartEl = document.createElement('div');
      sChartEl.style.cssText = 'width:320px;height:120px;';
      shadow.append(sTableEl, sChartEl);
      const sTable = new Table(sTableEl, { rows: [{ id: '1', name: 'S' }] });
      const sChart = new Chart(sChartEl, { type: 'bar', xField: 'q', yField: 'v', data: [{ q: 'Q1', v: 5 }] });
      const shadowTableStyles = shadow.querySelectorAll('style[data-pt-base-styles="true"]').length;
      const shadowChartStyles = shadow.querySelectorAll('style[data-pc-base-styles="true"]').length;

      sTable.destroy();
      sChart.destroy();
      table.destroy();
      chart.destroy();
      host.remove();
      overrideStyle.remove();

      return {
        tableRadius,
        chartLegendGap,
        docTableStyleCount,
        docChartStyleCount,
        shadowTableStyles,
        shadowChartStyles,
      };
    });

    expect(result.tableRadius).toBe('16px');
    expect(result.chartLegendGap).toBe('20px');
    expect(result.docTableStyleCount).toBe(1);
    expect(result.docChartStyleCount).toBe(1);
    expect(result.shadowTableStyles).toBe(1);
    expect(result.shadowChartStyles).toBe(1);
  });

  test('applies tabular-nums typography and 4-level dark tonal surface ladder', async ({
    page,
  }) => {
    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const [{ Table }, { Chart }, { injectUiStyles, renderStatStripHtml }] = await Promise.all([
        import('/packages/table/src/index.ts'),
        import('/packages/charts/src/index.ts'),
        import('/packages/ui/src/index.ts'),
      ]);

      injectUiStyles(document);
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:0;top:0;width:640px;background:#fff;z-index:9999;';
      document.body.appendChild(host);

      const tableEl = document.createElement('div');
      tableEl.style.height = '200px';
      host.appendChild(tableEl);
      const table = new Table(tableEl, {
        rows: [
          { id: '1', name: 'Alpha', amount: 1200 },
          { id: '2', name: 'Beta', amount: 2400 },
        ],
        columns: [
          { key: 'name', label: 'Name', width: 120 },
          { key: 'amount', label: 'Amount', width: 120, align: 'right', valueFormat: 'currency', aggFunc: 'sum' },
        ],
        pinnedTotals: true,
      });

      const kpiEl = document.createElement('div');
      kpiEl.style.cssText = 'width:240px;height:120px;';
      host.appendChild(kpiEl);
      const kpi = new Chart(kpiEl, {
        type: 'kpi',
        yField: 'amount',
        valueFormat: 'currency',
        kpiLabel: 'Revenue',
        data: [{ amount: 3600 }],
      });

      const barEl = document.createElement('div');
      barEl.style.cssText = 'width:320px;height:180px;';
      host.appendChild(barEl);
      const bar = new Chart(barEl, {
        type: 'bar',
        xField: 'q',
        yField: 'v',
        data: [{ q: 'Q1', v: 10 }, { q: 'Q2', v: 20 }],
      });

      const uiEl = document.createElement('div');
      uiEl.innerHTML = renderStatStripHtml({
        items: [{ label: 'ARR', value: '$124,000' }],
      });
      host.appendChild(uiEl);

      const numCell = tableEl.querySelector('.pt-table-cell-numeric') as HTMLElement | null;
      const totalsRow = tableEl.querySelector('[data-pt-totals-row="true"]') as HTMLElement | null;
      const kpiValue = kpiEl.querySelector('.pc-kpi-value') as HTMLElement | null;
      const svgText = barEl.querySelector('svg text') as SVGElement | null;
      const statVal = uiEl.querySelector('.pui-stat-value') as HTMLElement | null;

      // Dark tonal surface progression check on Deck root
      const deckRoot = document.querySelector('#deck-mount .pd-root') as HTMLElement;
      const prevTheme = deckRoot.getAttribute('data-theme');
      deckRoot.setAttribute('data-theme', 'dark');
      const deckStyle = getComputedStyle(deckRoot);
      const ladder = {
        bg: deckStyle.getPropertyValue('--pd-bg').trim().toLowerCase(),
        surface: deckStyle.getPropertyValue('--pd-surface').trim().toLowerCase(),
        surfaceRaised: deckStyle.getPropertyValue('--pd-surface-raised').trim().toLowerCase(),
        surfaceOverlay: deckStyle.getPropertyValue('--pd-surface-overlay').trim().toLowerCase(),
      };
      if (prevTheme) deckRoot.setAttribute('data-theme', prevTheme);
      else deckRoot.removeAttribute('data-theme');

      const out = {
        tableCellFvn: numCell ? getComputedStyle(numCell).fontVariantNumeric : '',
        totalsFvn: totalsRow ? getComputedStyle(totalsRow).fontVariantNumeric : '',
        kpiFvn: kpiValue ? getComputedStyle(kpiValue).fontVariantNumeric : '',
        svgTextFvn: svgText ? getComputedStyle(svgText).fontVariantNumeric : '',
        statFvn: statVal ? getComputedStyle(statVal).fontVariantNumeric : '',
        ladder,
      };

      table.destroy();
      kpi.destroy();
      bar.destroy();
      host.remove();
      return out;
    });

    expect(result.tableCellFvn).toContain('tabular-nums');
    expect(result.totalsFvn).toContain('tabular-nums');
    expect(result.kpiFvn).toContain('tabular-nums');
    expect(result.svgTextFvn).toContain('tabular-nums');
    expect(result.statFvn).toContain('tabular-nums');
    expect(result.ladder).toEqual({
      bg: '#090d16',
      surface: '#0f172a',
      surfaceRaised: '#162033',
      surfaceOverlay: '#1e293b',
    });
  });

  test('UX1.4: patternFills renders unique SVG pattern defs and forced-colors mode runs cleanly', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const [{ Chart }, { deriveBrandPalette }] = await Promise.all([
        import('/packages/charts/src/index.ts'),
        import('/packages/ui/src/index.ts'),
      ]);

      const palette = deriveBrandPalette('#eab308');
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;inset:0;z-index:9999;background:Canvas;padding:16px;';
      document.body.appendChild(host);

      const barHost = document.createElement('div');
      barHost.style.cssText = 'width:400px;height:220px;';
      const pieHost = document.createElement('div');
      pieHost.style.cssText = 'width:320px;height:220px;';
      host.append(barHost, pieHost);

      const bar = new Chart(barHost, {
        type: 'bar',
        xField: 'q',
        series: [
          { key: 'a', label: 'Series A' },
          { key: 'b', label: 'Series B' },
        ],
        data: [
          { q: 'Q1', a: 40, b: 25 },
          { q: 'Q2', a: 55, b: 35 },
        ],
        patternFills: true,
        showLegend: true,
      });

      const pie = new Chart(pieHost, {
        type: 'pie',
        xField: 'k',
        yField: 'v',
        data: [
          { k: 'Direct', v: 60 },
          { k: 'Partner', v: 40 },
        ],
        patternFills: true,
        showLegend: true,
      });

      const barPatterns = barHost.querySelectorAll('.pc-chart-canvas svg defs pattern').length;
      const barUrlFills = Array.from(barHost.querySelectorAll('.pc-chart-canvas svg rect[fill^="url(#"]')).length;
      const barSwatches = barHost.querySelectorAll('.pc-chart-legend [data-pc-pattern-swatch]').length;
      const piePatterns = pieHost.querySelectorAll('.pc-chart-canvas svg defs pattern').length;
      const pieUrlFills = Array.from(pieHost.querySelectorAll('.pc-chart-canvas svg path[fill^="url(#"]')).length;
      const pieSwatches = pieHost.querySelectorAll('.pc-chart-legend [data-pc-pattern-swatch]').length;

      bar.destroy();
      pie.destroy();
      host.remove();

      return {
        barPatterns,
        barUrlFills,
        barSwatches,
        piePatterns,
        pieUrlFills,
        pieSwatches,
        lightContrast: palette.contrast.lightAccentContrastOnAccent,
        darkContrast: palette.contrast.darkAccentTextOnSurface,
      };
    });

    expect(result.barPatterns).toBe(2);
    expect(result.barUrlFills).toBeGreaterThanOrEqual(4);
    expect(result.barSwatches).toBe(2);
    expect(result.piePatterns).toBe(2);
    expect(result.pieUrlFills).toBe(2);
    expect(result.pieSwatches).toBe(2);
    expect(result.lightContrast).toBeGreaterThanOrEqual(4.5);
    expect(result.darkContrast).toBeGreaterThanOrEqual(4.5);
    expect(errors).toEqual([]);
  });

  test('UX3.5: exposes canonical motion tokens and zeroes them under prefers-reduced-motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const normal = await page.evaluate(async () => {
      const { injectUiStyles } = await import('/packages/ui/src/index.ts');
      injectUiStyles(document);
      const wrap = document.createElement('div');
      wrap.className = 'pui-surface';
      wrap.id = 'ux35-pui';
      document.body.appendChild(wrap);

      const deckStyle = getComputedStyle(document.querySelector('.pd-root')!);
      const uiStyle = getComputedStyle(wrap);
      return {
        deckFast: deckStyle.getPropertyValue('--pd-duration-fast').trim(),
        deckNormal: deckStyle.getPropertyValue('--pd-duration-normal').trim(),
        deckEase: deckStyle.getPropertyValue('--pd-ease-standard').trim(),
        uiFast: uiStyle.getPropertyValue('--pui-duration-fast').trim(),
        uiNormal: uiStyle.getPropertyValue('--pui-duration-normal').trim(),
      };
    });

    expect(normal.deckFast).toBe('120ms');
    expect(normal.deckNormal).toBe('200ms');
    expect(normal.deckEase).toBe('cubic-bezier(0.2, 0, 0, 1)');
    expect(normal.uiFast).toBe('120ms');
    expect(normal.uiNormal).toBe('200ms');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    const reduced = await page.evaluate(() => {
      const deckStyle = getComputedStyle(document.querySelector('.pd-root')!);
      const uiWrap = document.getElementById('ux35-pui')!;
      const uiStyle = getComputedStyle(uiWrap);
      const out = {
        deckFast: deckStyle.getPropertyValue('--pd-duration-fast').trim(),
        deckNormal: deckStyle.getPropertyValue('--pd-duration-normal').trim(),
        uiFast: uiStyle.getPropertyValue('--pui-duration-fast').trim(),
        uiNormal: uiStyle.getPropertyValue('--pui-duration-normal').trim(),
      };
      uiWrap.remove();
      return out;
    });

    expect(reduced.deckFast).toBe('0ms');
    expect(reduced.deckNormal).toBe('0ms');
    expect(reduced.uiFast).toBe('0ms');
    expect(reduced.uiNormal).toBe('0ms');
  });
});
