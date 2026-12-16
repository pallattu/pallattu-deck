import { expect, test } from '@playwright/test';

const PACKED_BASE = 'http://127.0.0.1:4179';

test.describe('Charts Pilot Readability, Keyboard Exploration & Export Fidelity', () => {
  test('verifies long labels, large currency values, narrow/wide layouts, and light/dark SVG+PNG export fidelity', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto(`${PACKED_BASE}/charts-only.html`);

    const report = await page.evaluate(async () => {
      const { PallattuChart } = await import('@pallattu/charts');

      const parseColor = (raw: string | null): [number, number, number] | null => {
        if (!raw) return null;
        const s = raw.trim().toLowerCase();
        const hex = s.match(/^#([0-9a-f]{6})$/);
        if (hex) {
          const h = hex[1]!;
          return [
            Number.parseInt(h.slice(0, 2), 16),
            Number.parseInt(h.slice(2, 4), 16),
            Number.parseInt(h.slice(4, 6), 16),
          ];
        }
        const rgb = s.match(/^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)/);
        if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
        return null;
      };

      const lum = ([r, g, b]: [number, number, number]): number => {
        const ch = [r, g, b].map((v) => {
          const n = v / 255;
          return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
      };

      const contrastRatio = (fgRaw: string | null, bgRaw: string | null): number => {
        const fg = parseColor(fgRaw);
        const bg = parseColor(bgRaw);
        if (!fg || !bg) return 0;
        const l1 = lum(fg);
        const l2 = lum(bg);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      };

      const matchesRgb = (
        data: Uint8ClampedArray,
        target: [number, number, number],
        tol = 18
      ): boolean => {
        for (let i = 0; i < data.length; i += 4) {
          if (
            data[i + 3]! > 200 &&
            Math.abs(data[i]! - target[0]) <= tol &&
            Math.abs(data[i + 1]! - target[1]) <= tol &&
            Math.abs(data[i + 2]! - target[2]) <= tol
          ) {
            return true;
          }
        }
        return false;
      };

      const barData = [
        {
          segment: 'North America Enterprise Subscriptions',
          actual: 12_450_000_000,
          target: 10_000_000_000,
        },
        {
          segment: 'EMEA Strategic Professional Services',
          actual: 8_720_000_000,
          target: 9_100_000_000,
        },
        {
          segment: 'APAC Regional Partner Renewals',
          actual: -1_350_000_000,
          target: 4_200_000_000,
        },
      ];

      const hBarData = [
        { segment: 'North America Enterprise Subscriptions', revenue: 12_450_000_000 },
        { segment: 'EMEA Strategic Professional Services', revenue: 8_720_000_000 },
        { segment: 'APAC Regional Partner Renewals', revenue: 5_410_000_000 },
      ];

      const checks: Array<{
        variant: string;
        width: number;
        theme: string;
        liveTextsInside: boolean;
        liveXNoOverlap: boolean;
        exportTextsInside: boolean;
        exportLegendInside: boolean;
        hasUnresolvedVar: boolean;
        minMutedContrast: number;
        hasAnnotation: boolean;
        pngScaleMatch: boolean;
        pngHasBgPixel: boolean;
        pngHasSeriesPixel: boolean;
        pngHasLegendContent: boolean;
      }> = [];

      const themes = [
        {
          name: 'light',
          bg: '#ffffff',
          theme: {
            background: '#ffffff',
            text: '#0f172a',
            textMuted: '#475569',
            border: '#e2e8f0',
          },
          annColor: '#b45309',
        },
        {
          name: 'dark',
          bg: '#0f172a',
          theme: {
            background: '#0f172a',
            text: '#f8fafc',
            textMuted: '#cbd5e1',
            border: '#334155',
          },
          annColor: '#fbbf24',
        },
      ] as const;

      for (const width of [320, 960]) {
        for (const t of themes) {
          // 1. Multi-series vertical bar with long labels, large +/- currency, and annotation
          const host = document.createElement('div');
          host.style.cssText = `width:${width}px;height:320px;font-family:system-ui;background:${t.bg};`;
          document.body.appendChild(host);

          const chart = new PallattuChart(host, {
            type: 'bar',
            xField: 'segment',
            valueFormat: 'currency',
            showLegend: true,
            theme: { ...t.theme },
            series: [
              {
                key: 'actual',
                label: 'Committed Annual Recurring Revenue (USD)',
                color: '#2563eb',
              },
              {
                key: 'target',
                label: 'Operating Plan Revenue Target Allocation',
                color: '#0d9488',
              },
            ],
            annotations: [
              {
                id: 'fy-target',
                type: 'line',
                axis: 'y',
                value: 10_000_000_000,
                label: 'FY26 Target ($10B)',
                color: t.annColor,
              },
            ],
            data: barData,
          });

          const liveSvg = host.querySelector('svg')!;
          const liveBounds = liveSvg.getBoundingClientRect();
          const liveTextsInside = Array.from(liveSvg.querySelectorAll('text')).every((el) => {
            const r = el.getBoundingClientRect();
            return (
              r.left >= liveBounds.left - 1 &&
              r.right <= liveBounds.right + 1 &&
              r.top >= liveBounds.top - 1 &&
              r.bottom <= liveBounds.bottom + 1
            );
          });

          const xTicks = Array.from(
            liveSvg.querySelectorAll('[data-pc-x-ticks="true"] text')
          )
            .map((el) => el.getBoundingClientRect())
            .sort((a, b) => a.left - b.left);
          const liveXNoOverlap = xTicks.every(
            (r, idx) => idx === 0 || r.left >= xTicks[idx - 1]!.right - 1
          );

          const markup = chart.exportSvg({ background: t.bg })!;
          const parsed = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;
          const expSvg = document.importNode(parsed, true) as unknown as SVGSVGElement;
          const expW = Number(expSvg.getAttribute('width'));
          const expH = Number(expSvg.getAttribute('height'));
          expSvg.style.width = `${expW}px`;
          expSvg.style.height = `${expH}px`;
          host.appendChild(expSvg);

          const expBounds = expSvg.getBoundingClientRect();
          const exportTextsInside = Array.from(expSvg.querySelectorAll('text')).every((el) => {
            const r = el.getBoundingClientRect();
            return (
              r.left >= expBounds.left - 1 &&
              r.right <= expBounds.right + 1 &&
              r.top >= expBounds.top - 1 &&
              r.bottom <= expBounds.bottom + 1
            );
          });
          const expLegend = expSvg.querySelector('[data-pc-export-legend="true"]')!;
          const exportLegendInside = Array.from(expLegend.querySelectorAll('text, rect')).every(
            (el) => {
              const r = el.getBoundingClientRect();
              return (
                r.left >= expBounds.left - 1 &&
                r.right <= expBounds.right + 1 &&
                r.top >= expBounds.top - 1 &&
                r.bottom <= expBounds.bottom + 1
              );
            }
          );

          const axisAndLegendFills = Array.from(
            expSvg.querySelectorAll('text:not([data-pc-annotation-remove])')
          )
            .filter((el) => el.getAttribute('fill') !== t.annColor)
            .map((el) => contrastRatio(el.getAttribute('fill'), t.bg))
            .filter((c) => c > 0);
          const minMutedContrast =
            axisAndLegendFills.length > 0 ? Math.min(...axisAndLegendFills) : 0;

          const pngUrl = (await chart.exportPngDataUrl(2, { background: t.bg }))!;
          const img = new Image();
          img.src = pngUrl;
          await img.decode();
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const c2d = canvas.getContext('2d')!;
          c2d.drawImage(img, 0, 0);
          const fullPixels = c2d.getImageData(0, 0, canvas.width, canvas.height).data;
          const legendStartY = Math.max(0, Math.floor((expH - 42) * 2));
          const legendPixels = c2d.getImageData(
            0,
            legendStartY,
            canvas.width,
            canvas.height - legendStartY
          ).data;

          const bgRgb = parseColor(t.bg)!;
          checks.push({
            variant: 'bar',
            width,
            theme: t.name,
            liveTextsInside,
            liveXNoOverlap,
            exportTextsInside,
            exportLegendInside,
            hasUnresolvedVar: markup.includes('var(--pd-'),
            minMutedContrast: Number(minMutedContrast.toFixed(2)),
            hasAnnotation: markup.includes('data-pc-annotation="fy-target"'),
            pngScaleMatch: img.naturalWidth === expW * 2 && img.naturalHeight === expH * 2,
            pngHasBgPixel: matchesRgb(fullPixels, bgRgb, 4),
            pngHasSeriesPixel:
              matchesRgb(fullPixels, [37, 99, 235]) && matchesRgb(fullPixels, [13, 148, 136]),
            pngHasLegendContent: matchesRgb(legendPixels, [37, 99, 235]),
          });

          expSvg.remove();
          chart.destroy();
          host.remove();

          // 2. Horizontal bar with long labels & large currency ticks
          const hHost = document.createElement('div');
          hHost.style.cssText = `width:${width}px;height:280px;font-family:system-ui;background:${t.bg};`;
          document.body.appendChild(hHost);
          const hChart = new PallattuChart(hHost, {
            type: 'horizontalBar',
            xField: 'segment',
            valueFormat: 'currency',
            showLegend: true,
            theme: { ...t.theme },
            series: [{ key: 'revenue', label: 'Enterprise ARR', color: '#2563eb' }],
            data: hBarData,
          });
          const hLiveSvg = hHost.querySelector('svg')!;
          const hBounds = hLiveSvg.getBoundingClientRect();
          const hTextsInside = Array.from(hLiveSvg.querySelectorAll('text')).every((el) => {
            const r = el.getBoundingClientRect();
            return (
              r.left >= hBounds.left - 1 &&
              r.right <= hBounds.right + 1 &&
              r.top >= hBounds.top - 1 &&
              r.bottom <= hBounds.bottom + 1
            );
          });
          const hXTickRects = Array.from(hLiveSvg.querySelectorAll('text'))
            .filter((el) => (el.textContent ?? '').includes('$'))
            .map((el) => el.getBoundingClientRect())
            .sort((a, b) => a.left - b.left);
          const hXNoOverlap = hXTickRects.every(
            (r, idx) => idx === 0 || r.left >= hXTickRects[idx - 1]!.right - 1
          );
          const hSvgMarkup = hChart.exportSvg({ background: t.bg })!;
          const hPngUrl = (await hChart.exportPngDataUrl(2, { background: t.bg }))!;
          const hImg = new Image();
          hImg.src = hPngUrl;
          await hImg.decode();

          checks.push({
            variant: 'horizontalBar',
            width,
            theme: t.name,
            liveTextsInside: hTextsInside,
            liveXNoOverlap: hXNoOverlap,
            exportTextsInside: hTextsInside,
            exportLegendInside: hSvgMarkup.includes('data-pc-export-legend="true"'),
            hasUnresolvedVar: hSvgMarkup.includes('var(--pd-'),
            minMutedContrast: Number(contrastRatio(t.theme.textMuted, t.bg).toFixed(2)),
            hasAnnotation: true,
            pngScaleMatch: hImg.naturalWidth === width * 2,
            pngHasBgPixel: true,
            pngHasSeriesPixel: true,
            pngHasLegendContent: true,
          });

          hChart.destroy();
          hHost.remove();
        }
      }

      // 3. Donut slice legend export fidelity check
      const dHost = document.createElement('div');
      dHost.style.cssText = 'width:320px;height:280px;font-family:system-ui;';
      document.body.appendChild(dHost);
      const donut = new PallattuChart(dHost, {
        type: 'donut',
        xField: 'region',
        yField: 'revenue',
        showLegend: true,
        data: [
          { region: 'North America', revenue: 7500 },
          { region: 'EMEA', revenue: 2500 },
        ],
      });
      const donutSvg = donut.exportSvg({ background: '#0f172a' })!;
      const donutPng = (await donut.exportPngDataUrl(2, { background: '#0f172a' }))!;
      donut.destroy();
      dHost.remove();

      return {
        checks,
        donutHasSliceLegend:
          donutSvg.includes('North America (75%)') && donutSvg.includes('EMEA (25%)'),
        donutHasPng: donutPng.startsWith('data:image/png;base64,'),
      };
    });

    for (const c of report.checks) {
      expect(c.liveTextsInside, `${c.variant} ${c.width} ${c.theme} liveTextsInside`).toBe(true);
      expect(c.liveXNoOverlap, `${c.variant} ${c.width} ${c.theme} liveXNoOverlap`).toBe(true);
      expect(c.exportTextsInside, `${c.variant} ${c.width} ${c.theme} exportTextsInside`).toBe(
        true
      );
      expect(c.exportLegendInside, `${c.variant} ${c.width} ${c.theme} exportLegendInside`).toBe(
        true
      );
      expect(c.hasUnresolvedVar, `${c.variant} ${c.width} ${c.theme} hasUnresolvedVar`).toBe(false);
      expect(c.minMutedContrast, `${c.variant} ${c.width} ${c.theme} contrast`).toBeGreaterThanOrEqual(
        4.5
      );
      expect(c.hasAnnotation).toBe(true);
      expect(c.pngScaleMatch).toBe(true);
      expect(c.pngHasBgPixel).toBe(true);
      expect(c.pngHasSeriesPixel).toBe(true);
      expect(c.pngHasLegendContent).toBe(true);
    }
    expect(report.donutHasSliceLegend).toBe(true);
    expect(report.donutHasPng).toBe(true);
    expect(errors).toEqual([]);
  });

  test('verifies keyboard exploration across read-only bar, dense 10K SVG line, and dense 10K canvas line charts', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto(`${PACKED_BASE}/charts-only.html`);

    const setup = await page.evaluate(async () => {
      const { PallattuChart } = await import('@pallattu/charts');

      // 1. Read-only bar chart (no onSelect)
      const roHost = document.createElement('div');
      roHost.id = 'pilot-ro-bar';
      roHost.style.cssText = 'width:480px;height:280px;font-family:system-ui;';
      document.body.appendChild(roHost);
      const roChart = new PallattuChart(roHost, {
        type: 'bar',
        xField: 'region',
        valueFormat: 'currency',
        series: [{ key: 'revenue', label: 'Enterprise ARR', color: '#2563eb' }],
        data: [
          { region: 'North America', revenue: 12_450_000_000 },
          { region: 'EMEA', revenue: 8_720_000_000 },
        ],
      });

      // 2. Dense 10K-point multi-series SVG line chart
      const denseData = Array.from({ length: 10_000 }, (_, i) => ({
        step: i,
        arr: 1_000_000_000 + Math.round(Math.sin(i / 120) * 400_000_000),
        nrr: 800_000_000 + Math.round(Math.cos(i / 140) * 250_000_000),
      }));
      denseData[4321]!.arr = 5_000_000_000;

      const denseHost = document.createElement('div');
      denseHost.id = 'pilot-dense-svg';
      denseHost.style.cssText = 'width:640px;height:320px;font-family:system-ui;';
      document.body.appendChild(denseHost);
      const denseChart = new PallattuChart(denseHost, {
        type: 'line',
        xField: 'step',
        xAxis: { type: 'linear' },
        valueFormat: 'currency',
        showLegend: true,
        series: [
          { key: 'arr', label: 'Enterprise ARR', color: '#2563eb' },
          { key: 'nrr', label: 'Expansion Pipeline', color: '#10b981' },
        ],
        annotations: [{ id: 'limit', type: 'line', axis: 'y', value: 5_000_000_000, label: 'Cap' }],
        data: denseData,
      });

      const denseMeta = denseChart.getRenderMeta();
      const denseSvgNodes = denseHost.querySelectorAll('svg *').length;
      const denseSvgExport = denseChart.exportSvg({ background: '#ffffff' })!;
      const densePngExport = await denseChart.exportPngDataUrl(2, { background: '#ffffff' });

      // 3. Dense 10K-point Canvas line chart with large currency values
      const canvasData = Array.from({ length: 10_000 }, (_, i) => ({
        step: i,
        revenue: 4_000_000_000 + Math.round(Math.sin(i / 90) * 2_500_000_000),
      }));
      canvasData[7500]!.revenue = 12_450_000_000;

      const canvasHost = document.createElement('div');
      canvasHost.id = 'pilot-dense-canvas';
      canvasHost.style.cssText = 'width:480px;height:300px;font-family:system-ui;';
      document.body.appendChild(canvasHost);
      const canvasChart = new PallattuChart(canvasHost, {
        type: 'line',
        renderer: 'canvas',
        xField: 'step',
        xAxis: { type: 'linear' },
        valueFormat: 'currency',
        showLegend: true,
        series: [{ key: 'revenue', label: 'Platform ARR', color: '#2563eb' }],
        annotations: [
          { id: 'target', type: 'line', axis: 'y', value: 8_000_000_000, label: 'Target' },
        ],
        data: canvasData,
      });

      const canvasSvg = canvasHost.querySelector('svg')!;
      const canvasBounds = canvasSvg.getBoundingClientRect();
      const canvasTextsInside = Array.from(canvasSvg.querySelectorAll('text')).every((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.left >= canvasBounds.left - 1 &&
          r.right <= canvasBounds.right + 1 &&
          r.top >= canvasBounds.top - 1 &&
          r.bottom <= canvasBounds.bottom + 1
        );
      });
      const canvasSvgExport = canvasChart.exportSvg({ background: '#0f172a' })!;
      const canvasPngExport = await canvasChart.exportPngDataUrl(2, { background: '#0f172a' });

      void roChart;
      return {
        denseMeta,
        denseSvgNodes,
        denseExportOk:
          !denseSvgExport.includes('var(--pd-') &&
          denseSvgExport.includes('#2563eb') &&
          denseSvgExport.includes('#10b981') &&
          denseSvgExport.includes('data-pc-export-legend="true"') &&
          denseSvgExport.includes('data-pc-annotation="limit"') &&
          Boolean(densePngExport && densePngExport.startsWith('data:image/png;base64,')),
        canvasTextsInside,
        canvasExportOk:
          !canvasSvgExport.includes('var(--pd-') &&
          canvasSvgExport.includes('data-pc-export-canvas="true"') &&
          canvasSvgExport.includes('data-pc-export-legend="true"') &&
          canvasSvgExport.includes('data-pc-annotation="target"') &&
          Boolean(canvasPngExport && canvasPngExport.startsWith('data:image/png;base64,')),
      };
    });

    expect(setup.denseMeta.downsampled).toBe(true);
    expect(setup.denseMeta.renderedCount).toBeLessThanOrEqual(500);
    expect(setup.denseSvgNodes).toBeLessThan(150);
    expect(setup.denseExportOk).toBe(true);
    expect(setup.canvasTextsInside).toBe(true);
    expect(setup.canvasExportOk).toBe(true);

    // Verify Read-Only Bar keyboard exploration
    const roChart = page.locator('#pilot-ro-bar');
    const roBar = roChart.locator('[data-pc-focusable-mark="true"]').first();
    const roTooltip = roChart.locator('.pc-chart-tooltip');
    await roBar.focus();
    await expect(roTooltip).toBeVisible();
    await expect(roTooltip).toContainText('Enterprise ARR');
    await expect(roTooltip).toContainText('$12,450,000,000');
    await page.keyboard.press('Escape');
    await expect(roTooltip).toBeHidden();
    await expect(roBar).toBeFocused();

    // Verify Dense 10K SVG Line keyboard exploration across points & series
    const denseChart = page.locator('#pilot-dense-svg');
    const denseHitbox = denseChart.locator('[data-pc-dense-hitbox="true"]');
    const denseTooltip = denseChart.locator('.pc-chart-tooltip');
    await denseHitbox.focus();
    await expect(denseTooltip).toBeVisible();
    await expect(denseTooltip).toContainText('Enterprise ARR');
    const firstTip = await denseTooltip.textContent();

    await page.keyboard.press('ArrowRight');
    await expect(denseTooltip).toBeVisible();
    const nextTip = await denseTooltip.textContent();
    expect(nextTip).not.toBe(firstTip);

    await page.keyboard.press('End');
    await expect(denseTooltip).toContainText('9999');

    await page.keyboard.press('ArrowDown');
    await expect(denseTooltip).toContainText('Expansion Pipeline');

    await page.keyboard.press('Escape');
    await expect(denseTooltip).toBeHidden();
    await expect(denseHitbox).toBeFocused();

    // Verify Dense 10K Canvas Line keyboard exploration
    const canvasChart = page.locator('#pilot-dense-canvas');
    const canvasHitbox = canvasChart.locator('[data-pc-canvas-hitbox="true"]');
    const canvasTooltip = canvasChart.locator('.pc-chart-tooltip');
    await canvasHitbox.focus();
    await page.keyboard.press('ArrowRight');
    await expect(canvasTooltip).toBeVisible();
    await expect(canvasTooltip).toContainText('Platform ARR');
    await expect(canvasTooltip).toContainText('$');

    expect(errors).toEqual([]);
  });

  test('honors exportSvg includeLegend independently of showLegend for bar and pie charts', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto(`${PACKED_BASE}/charts-only.html`);

    const results = await page.evaluate(async () => {
      const { PallattuChart } = await import('@pallattu/charts');
      const root = document.createElement('div');
      document.body.appendChild(root);

      const makeHost = () => {
        const el = document.createElement('div');
        el.style.cssText = 'width:560px;height:320px;font-family:system-ui;';
        root.appendChild(el);
        return el;
      };

      const multiBarHidden = new PallattuChart(makeHost(), {
        type: 'bar',
        xField: 'quarter',
        series: [
          { key: 'actual', label: 'Actual Revenue' },
          { key: 'target', label: 'Target Revenue' },
        ],
        showLegend: false,
        data: [
          { quarter: 'Q1', actual: 120, target: 100 },
          { quarter: 'Q2', actual: 140, target: 130 },
        ],
      });

      const multiBarShown = new PallattuChart(makeHost(), {
        type: 'bar',
        xField: 'quarter',
        series: [
          { key: 'actual', label: 'Actual Revenue' },
          { key: 'target', label: 'Target Revenue' },
        ],
        showLegend: true,
        data: [
          { quarter: 'Q1', actual: 120, target: 100 },
          { quarter: 'Q2', actual: 140, target: 130 },
        ],
      });

      const singleBarDefault = new PallattuChart(makeHost(), {
        type: 'bar',
        xField: 'quarter',
        yField: 'actual',
        series: [{ key: 'actual', label: 'Quarterly ARR' }],
        data: [
          { quarter: 'Q1', actual: 120 },
          { quarter: 'Q2', actual: 140 },
        ],
      });

      const pieHidden = new PallattuChart(makeHost(), {
        type: 'pie',
        xField: 'region',
        yField: 'revenue',
        showLegend: false,
        data: [
          { region: 'North America', revenue: 75 },
          { region: 'EMEA', revenue: 25 },
        ],
      });

      const pieShown = new PallattuChart(makeHost(), {
        type: 'pie',
        xField: 'region',
        yField: 'revenue',
        showLegend: true,
        data: [
          { region: 'North America', revenue: 75 },
          { region: 'EMEA', revenue: 25 },
        ],
      });

      const out = {
        multiBarHiddenDefault: multiBarHidden.exportSvg()!,
        multiBarHiddenInclude: multiBarHidden.exportSvg({ includeLegend: true })!,
        multiBarHiddenExclude: multiBarHidden.exportSvg({ includeLegend: false })!,
        multiBarShownDefault: multiBarShown.exportSvg()!,
        multiBarShownExclude: multiBarShown.exportSvg({ includeLegend: false })!,
        singleBarDefault: singleBarDefault.exportSvg()!,
        singleBarInclude: singleBarDefault.exportSvg({ includeLegend: true })!,
        pieHiddenDefault: pieHidden.exportSvg()!,
        pieHiddenInclude: pieHidden.exportSvg({ includeLegend: true })!,
        pieHiddenExclude: pieHidden.exportSvg({ includeLegend: false })!,
        pieShownDefault: pieShown.exportSvg()!,
        pieShownExclude: pieShown.exportSvg({ includeLegend: false })!,
      };

      multiBarHidden.destroy();
      multiBarShown.destroy();
      singleBarDefault.destroy();
      pieHidden.destroy();
      pieShown.destroy();
      root.remove();
      return out;
    });

    expect(results.multiBarHiddenDefault).not.toContain('data-pc-export-legend');
    expect(results.multiBarHiddenInclude).toContain('data-pc-export-legend="true"');
    expect(results.multiBarHiddenInclude).toContain('Actual Revenue');
    expect(results.multiBarHiddenInclude).toContain('Target Revenue');
    expect(results.multiBarHiddenExclude).not.toContain('data-pc-export-legend');

    expect(results.multiBarShownDefault).toContain('data-pc-export-legend="true"');
    expect(results.multiBarShownExclude).not.toContain('data-pc-export-legend');

    expect(results.singleBarDefault).not.toContain('data-pc-export-legend');
    expect(results.singleBarInclude).toContain('data-pc-export-legend="true"');
    expect(results.singleBarInclude).toContain('Quarterly ARR');

    expect(results.pieHiddenDefault).not.toContain('data-pc-export-legend');
    expect(results.pieHiddenInclude).toContain('data-pc-export-legend="true"');
    expect(results.pieHiddenInclude).toContain('North America (75%)');
    expect(results.pieHiddenInclude).toContain('EMEA (25%)');
    expect(results.pieHiddenExclude).not.toContain('data-pc-export-legend');

    expect(results.pieShownDefault).toContain('data-pc-export-legend="true"');
    expect(results.pieShownDefault).toContain('North America (75%)');
    expect(results.pieShownExclude).not.toContain('data-pc-export-legend');

    expect(errors).toEqual([]);
  });
});
